const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

function toUtcMidnightTimestamp(date: Date): number {
  return Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate()
  );
}

export function tryParseUtcDate(value: string): Date | null {
  const match = DATE_ONLY_REGEX.exec(value.trim());
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }

  return parsed;
}

export function isValidDateString(value: string): boolean {
  return tryParseUtcDate(value) !== null;
}

export function parseUtcDate(value: string): Date {
  const parsed = tryParseUtcDate(value);
  if (!parsed) {
    throw new Error(`Invalid YYYY-MM-DD date string: "${value}"`);
  }
  return parsed;
}

export function formatUtcDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function diffDays(checkIn: Date, checkOut: Date): number {
  const start = toUtcMidnightTimestamp(checkIn);
  const end = toUtcMidnightTimestamp(checkOut);
  return Math.round((end - start) / MS_PER_DAY);
}

/**
 * Overlap rule: [A_in, A_out) and [B_in, B_out) conflict iff A_in < B_out && A_out > B_in.
 * Same-day turnover (e.g. 10-12 and 12-14) does NOT conflict.
 */
export function hasDateOverlap(
  aIn: Date,
  aOut: Date,
  bIn: Date,
  bOut: Date
): boolean {
  const aStart = toUtcMidnightTimestamp(aIn);
  const aEnd = toUtcMidnightTimestamp(aOut);
  const bStart = toUtcMidnightTimestamp(bIn);
  const bEnd = toUtcMidnightTimestamp(bOut);

  return aStart < bEnd && aEnd > bStart;
}
