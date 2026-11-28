import { z } from "zod";

export const guestPhonePattern = "\\+[1-9][0-9]{7,14}";
export const guestContactSchema = z.object({
  phoneNumber: z.string().trim().regex(new RegExp(`^${guestPhonePattern}$`), "Enter a mobile number with its country code."),
  email: z.string().trim().max(254).email("Enter a valid email address."),
});
