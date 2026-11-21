import { z } from "zod";

export const weddingSides = ["BRIDE", "GROOM"] as const;
export const weddingSideSchema = z.enum(weddingSides);
export type WeddingSide = (typeof weddingSides)[number];
