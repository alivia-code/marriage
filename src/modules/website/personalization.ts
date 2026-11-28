import { z } from "zod";

export const photoSlotSchema = z.enum(["couple", "bride", "groom"]);
export type PhotoSlot = z.infer<typeof photoSlotSchema>;
export const maxPhotoUpload = 3 * 1024 * 1024;
export const maxStoredPhoto = 240 * 1024;

export const personalizationFields = z.object({
  storyTitle: z.string().trim().max(120),
  storyDescription: z.string().trim().max(1500),
  brideOccupation: z.string().trim().max(120),
  groomOccupation: z.string().trim().max(120),
  brideMessage: z.string().trim().max(600),
  groomMessage: z.string().trim().max(600),
});
export type PersonalizationFields = z.infer<typeof personalizationFields>;
export type WeddingPhotos = Partial<Record<PhotoSlot, string>>;
export type WeddingPersonalization = { fields: PersonalizationFields; photos: WeddingPhotos };

export const emptyPersonalization: PersonalizationFields = {
  storyTitle: "", storyDescription: "", brideOccupation: "", groomOccupation: "", brideMessage: "", groomMessage: "",
};

const storedPhoto = z.string().max(4 * Math.ceil(maxStoredPhoto / 3)).regex(/^[A-Za-z0-9+/]+={0,2}$/);

export function readPersonalization(value: unknown): WeddingPersonalization {
  const record = z.object({ fields: z.unknown().optional(), photos: z.unknown().optional() }).safeParse(value).data;
  const savedFields = z.record(z.string(), z.unknown()).safeParse(record?.fields).data;
  const savedPhotos = z.record(z.string(), z.unknown()).safeParse(record?.photos).data;
  const fields = { ...emptyPersonalization };
  const photos: WeddingPhotos = {};
  for (const key of Object.keys(emptyPersonalization) as (keyof PersonalizationFields)[]) {
    fields[key] = personalizationFields.shape[key].safeParse(savedFields?.[key]).data ?? "";
  }
  for (const slot of photoSlotSchema.options) {
    const photo = storedPhoto.safeParse(savedPhotos?.[slot]).data;
    if (photo) photos[slot] = photo;
  }
  return { fields, photos };
}

export function photoUrl(photo: string) {
  return `data:image/webp;base64,${photo}`;
}
