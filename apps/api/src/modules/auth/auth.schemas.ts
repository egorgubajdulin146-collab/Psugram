import { z } from "zod";

const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?\d{10,15}$/, "Phone must be 10-15 digits, optional + at start");

export const registerSchema = z.object({
  phone: phoneSchema,
  password: z
    .string()
    .min(6, "Password must contain at least 6 characters")
    .max(72, "Password is too long"),
  displayName: z
    .string()
    .trim()
    .min(2, "Display name must contain at least 2 characters")
    .max(32, "Display name is too long")
    .optional()
});

export const loginSchema = z.object({
  phone: phoneSchema,
  password: z.string().min(1)
});

export const updateProfileSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(2, "Display name must contain at least 2 characters")
      .max(32, "Display name is too long")
      .optional(),
    currentPassword: z
      .string()
      .min(6, "Current password must contain at least 6 characters")
      .max(72, "Current password is too long")
      .optional(),
    newPassword: z
      .string()
      .min(6, "New password must contain at least 6 characters")
      .max(72, "New password is too long")
      .optional()
  })
  .refine(
    (input) =>
      typeof input.displayName === "string" ||
      typeof input.currentPassword === "string" ||
      typeof input.newPassword === "string",
    {
      message: "Nothing to update"
    }
  )
  .refine(
    (input) =>
      (typeof input.currentPassword === "string" &&
        typeof input.newPassword === "string") ||
      (typeof input.currentPassword !== "string" &&
        typeof input.newPassword !== "string"),
    {
      message: "Both currentPassword and newPassword are required for password change"
    }
  );
