import { today } from "../../lib/api";

export type Period = { start: string; end: string };
export type Preset = "month" | "year" | "all" | "custom";
export type Selection = {
  preset: Preset;
  period: Period;
  calendarMonth?: boolean;
  offset?: number;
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
  offset = 0,
  anchor = today(),
): Period {
  const months = preset === "month" ? 1 : 12;
  const start = shiftMonths(anchor, (offset - 1) * months);
  const end = shiftMonths(anchor, offset * months);
  // The current window includes both anniversary dates. Adjacent windows share neither boundary.
  return {
    start: offset > 0 ? shiftDays(start, 1) : start,
    end: offset < 0 ? shiftDays(end, -1) : end,
  };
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
  if (calendarMonth)
    return calendarPeriod(shiftMonths(period.start, direction).slice(0, 7));
  if (preset === "year" || preset === "month")
    return presetPeriod(preset, (selection.offset ?? 0) + direction);
  const days =
    (Date.parse(period.end) - Date.parse(period.start)) / 86_400_000 + 1;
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
