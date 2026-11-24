"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { WorkspaceIcon } from "@/modules/dashboard/components/dashboard-shell";
import { workspaceApi } from "@/modules/dashboard/workspace-api";
import {
  changedTaskDetails, createTaskSchema, defaultTaskPriority, maxTaskDescriptionLength, taskPriorities,
  type TaskDetails, type TaskEvent, type WeddingTask,
} from "../task-schema";
import styles from "./wedding-checklist.module.css";

const blankTask: TaskDetails = {
  name: "", assignee: "", description: "", priority: defaultTaskPriority, dueDate: null, eventId: null,
};
const priorityLabels = { HIGH: "High", NORMAL: "Normal", LOW: "Low" } as const;
const filters = [["ALL", "All"], ["PENDING", "To Do"], ["COMPLETED", "Completed"]] as const;
type Filter = typeof filters[number][0];
const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" });
const formatDate = (date: string) => dateFormat.format(new Date(`${date}T00:00:00Z`));
const messageFrom = (error: unknown) => error instanceof Error ? error.message : "Something went wrong. Please try again.";
type ReminderPreference = { enabled: boolean; hasEmail: boolean; emailVerified: boolean };
type Checklist = { tasks: WeddingTask[]; events: TaskEvent[]; reminders: ReminderPreference };
type Editor = { details: TaskDetails } & ({ id: null } | { id: string; original: TaskDetails });

export function WeddingChecklist({ weddingId }: { weddingId: string }) {
  const endpoint = `/api/v1/weddings/${weddingId}/tasks`;
  const [checklist, setChecklist] = useState<Checklist | null>(null);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [editor, setEditor] = useState<Editor | null>(null);
  const [editorError, setEditorError] = useState("");
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [savingReminder, setSavingReminder] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const filterGroup = useRef<HTMLDivElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const deleteTrigger = useRef<HTMLButtonElement | null>(null);
  const editorOpen = Boolean(editor);
  const tasks = checklist?.tasks ?? [];
  const completedCount = tasks.filter((task) => task.status === "COMPLETED").length;
  const visibleTasks = filter === "ALL" ? tasks : tasks.filter((task) => task.status === filter);

  useEffect(() => {
    const controller = new AbortController();
    workspaceApi<Checklist>(endpoint, { signal: controller.signal }).then((result) => {
      if (!controller.signal.aborted) setChecklist(result);
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setLoadError(messageFrom(error));
    });
    return () => controller.abort();
  }, [endpoint, attempt]);

  useEffect(() => {
    if (editorOpen) nameInput.current?.focus();
  }, [editorOpen]);

  function openEditor(trigger: HTMLElement, task?: WeddingTask) {
    returnFocus.current = trigger;
    if (task) {
      const { id, name, assignee, description, priority, dueDate, eventId } = task;
      const details = { name, assignee, description, priority, dueDate, eventId };
      setEditor({ id, details, original: createTaskSchema.parse(details) });
    } else {
      setEditor({ id: null, details: blankTask });
    }
    setConfirmDelete(null);
    setEditorError("");
    setActionError("");
    setMessage("");
  }

  function closeEditor() {
    setEditor(null);
    requestAnimationFrame(() => (returnFocus.current?.isConnected ? returnFocus.current : addButton.current)?.focus());
  }

  function change<K extends keyof TaskDetails>(field: K, value: TaskDetails[K]) {
    setEditor((current) => current && { ...current, details: { ...current.details, [field]: value } });
    setEditorError("");
  }

  function replaceTask(task: WeddingTask) {
    setChecklist((current) => current && { ...current, tasks: current.tasks.map((item) => item.id === task.id ? task : item) });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || busy) return;
    const parsed = createTaskSchema.safeParse(editor.details);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setEditorError(issue.message);
      const field = event.currentTarget.elements.namedItem(String(issue.path[0]));
      if (field instanceof HTMLElement) field.focus();
      return;
    }
    const changes = editor.id === null ? parsed.data : changedTaskDetails(editor.original, parsed.data);
    if (editor.id !== null && Object.keys(changes).length === 0) {
      setMessage("No changes to save.");
      closeEditor();
      return;
    }
    setBusy(true);
    setEditorError("");
    try {
      const { task } = await workspaceApi<{ task: WeddingTask }>(editor.id ? `${endpoint}/${editor.id}` : endpoint, {
        method: editor.id ? "PATCH" : "POST",
        body: JSON.stringify(changes),
      });
      if (editor.id) replaceTask(task);
      else {
        setChecklist((current) => current && { ...current, tasks: [...current.tasks, task] });
        if (filter === "COMPLETED") setFilter("PENDING");
      }
      setMessage(editor.id ? "Task updated." : "Task added.");
      closeEditor();
    } catch (error) { setEditorError(messageFrom(error)); }
    finally { setBusy(false); }
  }

  function focusActiveFilter() {
    requestAnimationFrame(() => filterGroup.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.focus());
  }

  async function toggle(task: WeddingTask) {
    if (busy) return;
    const status = task.status === "PENDING" ? "COMPLETED" : "PENDING";
    setBusy(true);
    setActionError("");
    setMessage("");
    try {
      const { task: updated } = await workspaceApi<{ task: WeddingTask }>(`${endpoint}/${task.id}`, {
        method: "PATCH", body: JSON.stringify({ status }),
      });
      replaceTask(updated);
      setMessage(status === "COMPLETED" ? "Task marked complete." : "Task reopened.");
      if (filter !== "ALL" && status !== filter) focusActiveFilter();
    } catch (error) { setActionError(messageFrom(error)); }
    finally { setBusy(false); }
  }

  async function remove(task: WeddingTask) {
    if (busy) return;
    setBusy(true);
    setActionError("");
    setMessage("");
    try {
      await workspaceApi(`${endpoint}/${task.id}`, { method: "DELETE" });
      setChecklist((current) => current && { ...current, tasks: current.tasks.filter((item) => item.id !== task.id) });
      setConfirmDelete(null);
      setMessage("Task deleted.");
      focusActiveFilter();
    } catch (error) { setActionError(messageFrom(error)); }
    finally { setBusy(false); }
  }

  async function saveReminderPreference(enabled: boolean) {
    setSavingReminder(true);
    setActionError("");
    setMessage("");
    try {
      const { reminders } = await workspaceApi<{ reminders: ReminderPreference }>(endpoint, {
        method: "PATCH", body: JSON.stringify({ enabled }),
      });
      setChecklist((current) => current && { ...current, reminders });
      setMessage(enabled ? "Task reminder emails enabled." : "Task reminder emails disabled.");
    } catch (error) { setActionError(messageFrom(error)); }
    finally { setSavingReminder(false); }
  }

  return <section className={styles.checklist} aria-labelledby="tasks-title">
    <header className={styles.header}>
      <div>
        <h1 id="tasks-title">Tasks &amp; Checklist</h1>
        <p>Keep track of what needs doing and who’s taking care of it.</p>
      </div>
      <button className={styles.primary} ref={addButton} type="button" disabled={!checklist || busy || editorOpen}
        onClick={(event) => openEditor(event.currentTarget)}><WorkspaceIcon name="add" /> Add task</button>
    </header>

    {checklist && <div className={styles.card}>
      <label className={styles.reminderPreference}>
        <input type="checkbox" checked={checklist.reminders.enabled}
          disabled={savingReminder || (!checklist.reminders.emailVerified && !checklist.reminders.enabled)}
          onChange={(event) => void saveReminderPreference(event.target.checked)} />
        Email me task reminders
      </label>
      <p>{checklist.reminders.emailVerified
        ? "Get one email for each task you create when it’s due today or tomorrow. The wedding owner covers tasks whose creator can’t receive reminders."
        : checklist.reminders.hasEmail
          ? <>Reminders require a verified email. <a href="/forgot-password">Reset your password</a> using the link sent to your account email to verify it.</>
          : "An account email is required to receive reminders."}</p>
    </div>}

    {!checklist && (loadError ? <div className={styles.card}>
      <p role="alert" className={styles.error}>{loadError}</p>
      <button type="button" onClick={() => { setLoadError(""); setAttempt((current) => current + 1); }}>Try again</button>
    </div> : <p role="status">Loading your checklist…</p>)}

    {checklist && <section className={styles.progressCard} aria-labelledby="task-progress-title">
      <div className={styles.progressMain}>
        <h2 id="task-progress-title">Checklist progress</h2>
        <p><strong>{completedCount} of {tasks.length}</strong> tasks complete</p>
        <progress aria-label="Tasks completed" value={completedCount} max={tasks.length || 1} />
      </div>
      <dl className={styles.progressCounts}>
        <div><dt>To Do</dt><dd>{tasks.length - completedCount}</dd></div>
        <div><dt>Completed</dt><dd>{completedCount}</dd></div>
      </dl>
    </section>}

    {editor && checklist && <form className={`${styles.card} ${styles.editor}`} aria-labelledby="task-form-title" onSubmit={save}>
      <h2 id="task-form-title">{editor.id ? "Edit task" : "Add a task"}</h2>
      <fieldset className={styles.fields} aria-label="Task details" disabled={busy}>
        <label className={styles.fullWidth}>Task name<input ref={nameInput} name="name" value={editor.details.name} required maxLength={120}
          onChange={(event) => change("name", event.target.value)} /></label>
        <label className={styles.fullWidth}>Description (optional)
          <textarea name="description" rows={3} maxLength={maxTaskDescriptionLength} value={editor.details.description}
            onChange={(event) => change("description", event.target.value)} />
        </label>
        <label>Who will do it?<input name="assignee" value={editor.details.assignee} required maxLength={120}
          aria-describedby="task-assignee-help" onChange={(event) => change("assignee", event.target.value)} />
          <small id="task-assignee-help">Type any name, including someone without an account.</small>
        </label>
        <label>Priority<select name="priority" value={editor.details.priority}
          onChange={(event) => change("priority", event.target.value as TaskDetails["priority"])}>
          {taskPriorities.map((priority) => <option key={priority} value={priority}>{priorityLabels[priority]}</option>)}
        </select></label>
        <label>Due date (optional)<input name="dueDate" type="date" min="0001-01-01" max="9999-12-31"
          value={editor.details.dueDate ?? ""} onChange={(event) => change("dueDate", event.target.value || null)} /></label>
        <label>Linked event (optional)<select name="eventId" value={editor.details.eventId ?? ""}
          onChange={(event) => change("eventId", event.target.value || null)}>
          <option value="">No linked event</option>
          {editor.details.eventId && !checklist.events.some((event) => event.id === editor.details.eventId) &&
            <option value={editor.details.eventId}>Event no longer on the schedule</option>}
          {checklist.events.map((event) => <option key={event.id} value={event.id}>{event.title} · {formatDate(event.date)}</option>)}
        </select></label>
      </fieldset>
      {editorError && <p className={styles.error} role="alert">{editorError}</p>}
      <div className={styles.actions}>
        <button className={styles.primary} type="submit" disabled={busy}>{busy ? "Saving…" : "Save task"}</button>
        <button type="button" disabled={busy} onClick={closeEditor}>Cancel</button>
      </div>
    </form>}

    <div role="status" className={message ? styles.feedback : undefined}>{message}</div>
    {actionError && <p role="alert" className={styles.error}>{actionError}</p>}
    {checklist && <>
      <div className={styles.listHeading}>
        <h2 id="task-list-title">Wedding tasks</h2>
        <div className={styles.filters} role="group" aria-label="Filter wedding tasks" ref={filterGroup}>
          {filters.map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value}
            disabled={busy || editorOpen} onClick={() => { setFilter(value); setConfirmDelete(null); setActionError(""); }}>{label}</button>)}
        </div>
      </div>
      {visibleTasks.length ? <ul className={styles.list} aria-labelledby="task-list-title">
      {visibleTasks.map((task) => {
        const completed = task.status === "COMPLETED";
        const linkedEvent = checklist.events.find((event) => event.id === task.eventId);
        const deleting = confirmDelete === task.id;
        return <li className={`${styles.card} ${styles.taskCard}`} key={task.id}>
          <div className={styles.cardHeading}>
            <h3>{task.name}</h3>
            <div className={styles.badges}>
              <span className={styles.priority} data-priority={task.priority}>{priorityLabels[task.priority]} priority</span>
              <span className={styles.badge} data-completed={completed}>{completed ? "Completed" : "To Do"}</span>
            </div>
          </div>
          {task.description && <p className={styles.description}>{task.description}</p>}
          <dl className={styles.metadata}>
            <div><dt>Assigned to</dt><dd>{task.assignee}</dd></div>
            {task.dueDate && <div><dt>Due date</dt><dd><time dateTime={task.dueDate}>{formatDate(task.dueDate)}</time></dd></div>}
            {task.eventId && <div><dt>Linked event</dt><dd>{linkedEvent?.title ?? "No longer on the schedule"}</dd></div>}
          </dl>
          <div className={styles.actions}>
            <button className={completed ? undefined : styles.primary} type="button" aria-disabled={busy || editorOpen || deleting}
              aria-label={`${completed ? "Reopen" : "Mark complete"}: ${task.name}`}
              onClick={() => { if (!editorOpen && !deleting) void toggle(task); }}>{completed ? "Reopen" : "Mark complete"}</button>
            <button type="button" disabled={busy || editorOpen || deleting} aria-label={`Edit: ${task.name}`}
              onClick={(event) => openEditor(event.currentTarget, task)}>Edit</button>
            <button type="button" disabled={busy || editorOpen} aria-expanded={deleting} aria-label={`Delete: ${task.name}`}
              onClick={(event) => {
                deleteTrigger.current = event.currentTarget;
                setConfirmDelete(deleting ? null : task.id);
                setActionError("");
              }}>Delete</button>
          </div>
          {deleting && <div className={styles.confirm}>
            <p>Delete “{task.name}” from the checklist?</p>
            <div className={styles.actions}>
              <button type="button" disabled={busy} onClick={() => {
                setConfirmDelete(null);
                setActionError("");
                deleteTrigger.current?.focus();
              }}>Cancel</button>
              <button className={styles.primary} type="button" disabled={busy} onClick={() => void remove(task)}>Yes, delete task</button>
            </div>
          </div>}
        </li>;
      })}
      </ul> : <p className={`${styles.card} ${styles.empty}`}>{!tasks.length
        ? <>No tasks yet. Choose <strong>Add task</strong> to get started.</>
        : filter === "COMPLETED" ? "No completed tasks yet." : "No tasks left to do."}</p>}
    </>}
  </section>;
}
