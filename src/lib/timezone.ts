import { formatInTimeZone, fromZonedTime, toZonedTime } from "date-fns-tz";
import { addDays, endOfDay, endOfMonth, endOfWeek, startOfDay, startOfMonth, startOfWeek, subDays } from "date-fns";
import type { ReminderType, TaskStatus } from "@/types/database";

export const DEFAULT_TIMEZONE = "Asia/Kolkata";

export function nowInIST(): Date {
  return toZonedTime(new Date(), DEFAULT_TIMEZONE);
}

export function formatIST(
  dateInput: string | Date | null | undefined,
  pattern = "dd MMM yyyy, hh:mm a"
): string {
  if (!dateInput) return "—";
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "—";
  return formatInTimeZone(date, DEFAULT_TIMEZONE, pattern);
}

export function formatISTDate(dateInput: string | Date | null | undefined): string {
  return formatIST(dateInput, "dd MMM yyyy");
}

export function formatISTTime(dateInput: string | Date | null | undefined): string {
  return formatIST(dateInput, "hh:mm a");
}

export function toISTIsoDate(date: Date = new Date()): string {
  return formatInTimeZone(date, DEFAULT_TIMEZONE, "yyyy-MM-dd");
}

export function istDateAndTimeToUtcIso(dateStr: string, timeStr = "18:00:00"): string {
  const normalizedTime = timeStr.length === 5 ? `${timeStr}:00` : timeStr;
  const utcDate = fromZonedTime(`${dateStr} ${normalizedTime}`, DEFAULT_TIMEZONE);
  return utcDate.toISOString();
}

export function isTaskOverdue(
  deadlineAt: string | null | undefined,
  status: TaskStatus,
  referenceDate: Date = new Date()
): boolean {
  if (!deadlineAt) return false;
  if (status === "completed" || status === "cancelled") return false;
  return new Date(deadlineAt).getTime() < referenceDate.getTime();
}

export function isTaskDueTodayIST(
  deadlineAt: string | null | undefined,
  status: TaskStatus,
  referenceDate: Date = new Date()
): boolean {
  if (!deadlineAt) return false;
  if (status === "completed" || status === "cancelled") return false;
  return toISTIsoDate(new Date(deadlineAt)) === toISTIsoDate(referenceDate);
}

export function isApproachingDeadline(
  deadlineAt: string | null | undefined,
  status: TaskStatus,
  withinHours = 48,
  referenceDate: Date = new Date()
): boolean {
  if (!deadlineAt) return false;
  if (status === "completed" || status === "cancelled") return false;
  const diff = new Date(deadlineAt).getTime() - referenceDate.getTime();
  return diff >= 0 && diff <= withinHours * 60 * 60 * 1000;
}

export function computeReminderTimestamp(
  deadlineDate: string,
  deadlineTime: string | null,
  reminderType: ReminderType,
  customDateTimeIso?: string
): string | null {
  if (reminderType === "custom") {
    return customDateTimeIso || null;
  }
  const baseUtc = new Date(istDateAndTimeToUtcIso(deadlineDate, deadlineTime || "09:30:00"));
  if (reminderType === "on_deadline") {
    return istDateAndTimeToUtcIso(deadlineDate, "09:00:00");
  }
  const offsetMap: Record<Exclude<ReminderType, "custom" | "on_deadline">, number> = {
    "1_day_before": 1,
    "2_days_before": 2,
    "3_days_before": 3,
  };
  const daysBefore = offsetMap[reminderType];
  const shifted = subDays(baseUtc, daysBefore);
  const shiftedDate = toISTIsoDate(shifted);
  return istDateAndTimeToUtcIso(shiftedDate, "09:30:00");
}

export function getISTDateRange(
  preset: "today" | "week" | "month" | "custom",
  customStart?: string,
  customEnd?: string
): { start: Date; end: Date } {
  const istNow = nowInIST();
  if (preset === "today") {
    return {
      start: fromZonedTime(startOfDay(istNow), DEFAULT_TIMEZONE),
      end: fromZonedTime(endOfDay(istNow), DEFAULT_TIMEZONE),
    };
  }
  if (preset === "week") {
    return {
      start: fromZonedTime(startOfWeek(istNow, { weekStartsOn: 1 }), DEFAULT_TIMEZONE),
      end: fromZonedTime(endOfWeek(istNow, { weekStartsOn: 1 }), DEFAULT_TIMEZONE),
    };
  }
  if (preset === "month") {
    return {
      start: fromZonedTime(startOfMonth(istNow), DEFAULT_TIMEZONE),
      end: fromZonedTime(endOfMonth(istNow), DEFAULT_TIMEZONE),
    };
  }
  const start = customStart
    ? new Date(istDateAndTimeToUtcIso(customStart, "00:00:00"))
    : fromZonedTime(startOfMonth(istNow), DEFAULT_TIMEZONE);
  const end = customEnd
    ? new Date(istDateAndTimeToUtcIso(customEnd, "23:59:59"))
    : fromZonedTime(addDays(endOfDay(istNow), 30), DEFAULT_TIMEZONE);
  return { start, end };
}
