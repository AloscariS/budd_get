import { today } from "../../lib/api";

export type Period = { start: string; end: string };
export type Preset = "month" | "year" | "all" | "custom";
export type Selection = {
  preset: Preset;
  period: Period;
  calendarMonth?: boolean;
};

function isoDate(value: Date) {
  const year = value.getUTCFullYear();
  return year > 0 && year < 10000 ? value.toISOString().slice(0, 10) : "";
}

function shiftDays(date: string, days: number) {
  const value = new Date(date);
  value.setUTCDate(value.getUTCDate() + days);
  return isoDate(value);
}

function shiftMonths(date: string, months: number) {
  const value = new Date(date);
  const day = value.getUTCDate();
  value.setUTCDate(1);
  value.setUTCMonth(value.getUTCMonth() + months + 1, 0);
  value.setUTCDate(Math.min(day, value.getUTCDate()));
  return isoDate(value);
}

export function periodDays({ start, end }: Period) {
  return (Date.parse(end) - Date.parse(start)) / 86_400_000 + 1;
}

export function validPeriod(period: Period) {
  return (
    [period.start, period.end].every(
      (date) =>
        /^\d{4}-\d{2}-\d{2}$/.test(date) && isoDate(new Date(date)) === date,
    ) && period.start <= period.end
  );
}

export function presetPeriod(
  preset: "month" | "year",
  anchor = today(),
): Period {
  if (preset === "month") return calendarPeriod(anchor.slice(0, 7));
  const year = anchor.slice(0, 4);
  return { start: year + "-01-01", end: year + "-12-31" };
}

export function calendarPeriod(month: string): Period {
  const start = `${month}-01`;
  return {
    start,
    end:
      shiftDays(shiftMonths(start, 1), -1) ||
      (month === "9999-12" ? "9999-12-31" : ""),
  };
}

export function adjacentPeriod(
  selection: Selection,
  direction: -1 | 1,
): Period {
  const { period, calendarMonth, preset } = selection;
  if (calendarMonth || preset === "month" || preset === "year") {
    const months = preset === "year" ? 12 : 1;
    return presetPeriod(
      preset === "year" ? "year" : "month",
      shiftMonths(period.start, direction * months),
    );
  }
  const days = periodDays(period);
  return {
    start: shiftDays(period.start, direction * days),
    end: shiftDays(period.end, direction * days),
  };
}

const dateLabel = new Intl.DateTimeFormat("it-IT", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "UTC",
});
export const periodLabel = (period: Period) =>
  `${dateLabel.format(new Date(period.start))} – ${dateLabel.format(new Date(period.end))}`;
