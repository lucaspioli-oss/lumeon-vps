import { z } from "zod";

export const tagCreateSchema = z.object({
  name: z.string().min(1).max(40),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  emoji: z.string().max(8).optional().nullable(),
});

export const tagUpdateSchema = tagCreateSchema.partial();

export const transactionTagsSchema = z.object({
  tagIds: z.array(z.string().min(1)).max(20),
});
