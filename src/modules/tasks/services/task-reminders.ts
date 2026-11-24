import { EmailDeliveryError, sendTaskReminderEmail } from "@/integrations/resend/client";
import { AccountModel } from "@/server/db/models/account";
import { WeddingMemberModel } from "@/server/db/models/wedding-member";
import { WeddingTaskModel } from "@/server/db/models/wedding-task";
import { WeddingModel } from "@/server/db/models/wedding";
import { connectToDatabase } from "@/server/db/mongodb";

const localDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" });
const displayDate = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", dateStyle: "medium" });

export async function sendUpcomingTaskReminders(checklistUrl: string, now = new Date()) {
  await connectToDatabase();
  const today = localDate.format(now);
  const tomorrow = new Date(Date.parse(today) + 86_400_000).toISOString().slice(0, 10);
  const summary = { sent: 0, failed: 0 };
  const weddings = WeddingModel.find({ status: "ACTIVE" }).select("ownerAccountId weddingTitle").lean().cursor();
  for await (const wedding of weddings) {
    const weddingId = wedding._id;
    const members = await WeddingMemberModel.find({
      weddingId, membershipStatus: "ACTIVE", role: { $in: ["ADMIN", "MANAGER"] },
    }).select("accountId taskReminderEmails").lean();
    if (!members.some((member) => member.taskReminderEmails)) continue;

    const accounts = await AccountModel.find({
      _id: { $in: members.map((member) => member.accountId) }, accountStatus: "ACTIVE", email: { $type: "string", $ne: "" },
    }).select("email").lean();
    const emails = new Map(accounts.map((account) => [account._id.toString(), account.email]));
    const preferences = new Map(members.map((member) => [member.accountId.toString(), member.taskReminderEmails]));
    const tasks = WeddingTaskModel.find({ weddingId, status: "PENDING", dueDate: { $in: [today, tomorrow] } })
      .select("dueDate name assignee createdByAccountId").lean().cursor();
    for await (const task of tasks) {
      if (!task.dueDate) continue;
      const creator = task.createdByAccountId?.toString();
      const responsible = creator && emails.has(creator) ? creator : wedding.ownerAccountId.toString();
      const to = emails.get(responsible);
      if (!to || !preferences.get(responsible)) continue;
      if (!await WeddingMemberModel.exists({
        weddingId, accountId: responsible, membershipStatus: "ACTIVE", role: { $in: ["ADMIN", "MANAGER"] }, taskReminderEmails: true,
      })) continue;
      if (!await AccountModel.exists({ _id: responsible, accountStatus: "ACTIVE", email: to, emailVerifiedFor: to })) continue;

      // Only one invocation can claim the task and due date. Keep the claim if
      // delivery is uncertain, since another attempt could send a duplicate.
      const claim = await WeddingTaskModel.updateOne({
        weddingId, _id: task._id, status: "PENDING", dueDate: task.dueDate,
        reminderAttemptedDates: { $ne: task.dueDate },
      }, { $addToSet: { reminderAttemptedDates: task.dueDate } }, { timestamps: false });
      if (!claim.modifiedCount) continue;

      try {
        await sendTaskReminderEmail({
          to, checklistUrl, weddingTitle: wedding.weddingTitle, taskName: task.name, assignee: task.assignee,
          taskId: task._id.toString(), dueDate: task.dueDate, dueDateLabel: displayDate.format(new Date(task.dueDate)),
        });
        summary.sent += 1;
      } catch (error) {
        summary.failed += 1;
        if (error instanceof EmailDeliveryError && error.definitelyRejected) {
          await WeddingTaskModel.updateOne(
            { weddingId, _id: task._id }, { $pull: { reminderAttemptedDates: task.dueDate } }, { timestamps: false },
          );
        }
      }
    }
  }
  return summary;
}
