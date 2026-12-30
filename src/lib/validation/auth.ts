import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const signupSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(100, "Full name must be 100 characters or fewer."),
    email: z.string().trim().email("Enter a valid work email address."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(72, "Password must be 72 characters or fewer."),
    confirmPassword: z.string().min(1, "Please confirm your password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export type SignupInput = z.infer<typeof signupSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(72, "Password must be 72 characters or fewer."),
    confirmPassword: z.string().min(1, "Please confirm your new password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const otpResetPasswordSchema = z
  .object({
    email: z.string().trim().email("Enter a valid email address."),
    otp: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Enter the 6-digit verification code sent to your email."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(72, "Password must be 72 characters or fewer."),
    confirmPassword: z.string().min(1, "Please confirm your new password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export type OtpResetPasswordInput = z.infer<typeof otpResetPasswordSchema>;

export const onboardingProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(100, "Full name must be 100 characters or fewer."),
  designation: z
    .string()
    .trim()
    .max(100, "Designation must be 100 characters or fewer.")
    .optional()
    .or(z.literal("")),
  departmentId: z
    .string()
    .uuid("Select a valid department.")
    .optional()
    .or(z.literal("")),
  phone: z
    .string()
    .trim()
    .max(30, "Phone number must be 30 characters or fewer.")
    .optional()
    .or(z.literal("")),
  timezone: z.string().trim().min(1, "Select a timezone.").max(64),
  weeklyCapacityHours: z.coerce
    .number()
    .finite()
    .min(1, "Weekly capacity must be at least 1 hour.")
    .max(168, "Weekly capacity cannot exceed 168 hours."),
});

export type OnboardingProfileInput = z.infer<typeof onboardingProfileSchema>;

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

export const companySetupSchema = z.object({
  companyName: z
    .string()
    .trim()
    .min(2, "Company name must be at least 2 characters.")
    .max(120, "Company name must be 120 characters or fewer."),
  defaultTimezone: z.string().trim().min(1, "Select a default timezone.").max(64),
  workHoursStart: z
    .string()
    .regex(timePattern, "Use 24-hour HH:MM format (e.g., 09:30)."),
  workHoursEnd: z
    .string()
    .regex(timePattern, "Use 24-hour HH:MM format (e.g., 18:30)."),
  escalationHoursOverdue: z.coerce
    .number()
    .int("Enter a whole number of hours.")
    .min(1, "Must be at least 1 hour.")
    .max(720, "Must be 720 hours or fewer."),
  staleTaskHours: z.coerce
    .number()
    .int("Enter a whole number of hours.")
    .min(1, "Must be at least 1 hour.")
    .max(720, "Must be 720 hours or fewer."),
  emailNotificationsEnabled: z.boolean(),
});

export type CompanySetupInput = z.infer<typeof companySetupSchema>;

export const COMMON_TIMEZONES = [
  { value: "Asia/Kolkata", label: "Asia/Kolkata (IST, UTC+05:30)" },
  { value: "UTC", label: "UTC (Coordinated Universal Time)" },
  { value: "Asia/Dubai", label: "Asia/Dubai (GST, UTC+04:00)" },
  { value: "Asia/Singapore", label: "Asia/Singapore (SGT, UTC+08:00)" },
  { value: "Europe/London", label: "Europe/London (GMT/BST)" },
  { value: "Europe/Berlin", label: "Europe/Berlin (CET/CEST)" },
  { value: "America/New_York", label: "America/New_York (EST/EDT)" },
  { value: "America/Chicago", label: "America/Chicago (CST/CDT)" },
  { value: "America/Los_Angeles", label: "America/Los_Angeles (PST/PDT)" },
] as const;
