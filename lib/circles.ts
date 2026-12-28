import type { CircleType, RecapDay } from "@/lib/types";

export const CIRCLE_TYPES: readonly CircleType[] = [
  "direct",
  "family",
  "friends",
] as const;

export const RECAP_DAYS: readonly RecapDay[] = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

export const DEFAULT_RECAP_DAY: RecapDay = "sunday";
export const DEFAULT_RECAP_TIME = "18:00:00";
export const DEFAULT_TIMEZONE = "Asia/Kolkata";

export const RECAP_DAY_OPTIONS: ReadonlyArray<{ value: RecapDay; label: string }> = [
  { value: "sunday", label: "Sunday" },
  { value: "monday", label: "Monday" },
  { value: "tuesday", label: "Tuesday" },
  { value: "wednesday", label: "Wednesday" },
  { value: "thursday", label: "Thursday" },
  { value: "friday", label: "Friday" },
  { value: "saturday", label: "Saturday" },
];

export const COMMON_TIMEZONES: ReadonlyArray<{ value: string; label: string }> = [
  { value: "Asia/Kolkata", label: "Asia/Kolkata (IST)" },
  { value: "Asia/Dubai", label: "Asia/Dubai (GST)" },
  { value: "Asia/Singapore", label: "Asia/Singapore (SGT)" },
  { value: "Europe/London", label: "Europe/London (UK)" },
  { value: "Europe/Berlin", label: "Europe/Berlin (CET)" },
  { value: "America/New_York", label: "America/New_York (ET)" },
  { value: "America/Chicago", label: "America/Chicago (CT)" },
  { value: "America/Los_Angeles", label: "America/Los_Angeles (PT)" },
  { value: "Australia/Sydney", label: "Australia/Sydney (AET)" },
  { value: "UTC", label: "UTC" },
];

export function isCircleType(value: unknown): value is CircleType {
  return (
    typeof value === "string" &&
    (CIRCLE_TYPES as readonly string[]).includes(value)
  );
}

export function isRecapDay(value: unknown): value is RecapDay {
  return (
    typeof value === "string" &&
    (RECAP_DAYS as readonly string[]).includes(value.toLowerCase())
  );
}

/**
 * Accepts "HH:MM" or "HH:MM:SS" (24-hour clock) and returns normalized "HH:MM:SS".
 */
export function normalizeRecapTime(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(trimmed);
  if (!match) return null;
  const [, hh, mm, ss = "00"] = match;
  return `${hh}:${mm}:${ss}`;
}

export function isValidTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || value.trim() === "") return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: value.trim() });
    return true;
  } catch {
    return false;
  }
}

export function formatRecapLabel(day: RecapDay, time: string, timezone: string): string {
  const dayLabel = day.charAt(0).toUpperCase() + day.slice(1);
  const shortTime = time.slice(0, 5);
  return `${dayLabel} at ${shortTime} · ${timezone}`;
}

const WEEKDAY_INDEX: Record<RecapDay, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

const SHORT_WEEKDAY_TO_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number;
}

function getZonedParts(date: Date, timezone: string): ZonedParts {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(date);
  const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? "0";
  const weekdayShort = pick("weekday");

  return {
    year: Number(pick("year")),
    month: Number(pick("month")),
    day: Number(pick("day")),
    hour: Number(pick("hour")) % 24,
    minute: Number(pick("minute")),
    second: Number(pick("second")),
    weekday: SHORT_WEEKDAY_TO_INDEX[weekdayShort] ?? 0,
  };
}

function zonedWallTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timezone: string
): Date {
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  let candidate = wallAsUtc;

  // Two passes handle DST transitions accurately.
  for (let i = 0; i < 2; i += 1) {
    const parts = getZonedParts(new Date(candidate), timezone);
    const seenAsUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second
    );
    candidate -= seenAsUtc - wallAsUtc;
  }

  return new Date(candidate);
}

/**
 * Computes the next upcoming UTC ISO timestamp matching the circle's
 * recap_day, recap_time, and timezone (always strictly in the future).
 */
export function getNextReleaseAt({
  recapDay,
  recapTime,
  timezone,
  from = new Date(),
}: {
  recapDay: RecapDay;
  recapTime: string;
  timezone: string;
  from?: Date;
}): string {
  const safeTz = isValidTimeZone(timezone) ? timezone.trim() : DEFAULT_TIMEZONE;
  const normalizedTime = normalizeRecapTime(recapTime) ?? DEFAULT_RECAP_TIME;
  const [targetHour, targetMinute, targetSecond] = normalizedTime
    .split(":")
    .map((n) => Number(n));
  const targetWeekday = WEEKDAY_INDEX[recapDay] ?? 0;

  const current = getZonedParts(from, safeTz);
  const daysAhead = (targetWeekday - current.weekday + 7) % 7;

  let candidate = zonedWallTimeToUtc(
    current.year,
    current.month,
    current.day + daysAhead,
    targetHour,
    targetMinute,
    targetSecond,
    safeTz
  );

  // If today's scheduled time has already passed, push to next week's slot.
  if (candidate.getTime() <= from.getTime()) {
    candidate = zonedWallTimeToUtc(
      current.year,
      current.month,
      current.day + daysAhead + 7,
      targetHour,
      targetMinute,
      targetSecond,
      safeTz
    );
  }

  return candidate.toISOString();
}
