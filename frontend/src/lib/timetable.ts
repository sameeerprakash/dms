import type { ClassSlot, SemesterRef } from "@/types/domain";

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** "09:55:00" → minutes after midnight. */
export const clockMinutes = (time: string) => {
  const [h = "0", m = "0"] = time.split(":");
  return Number(h) * 60 + Number(m);
};

/** "13:45:00" → "13:45". */
export const clockLabel = (time: string) => time.slice(0, 5);

/** The classes held on a calendar day: its weekday's timetable, but only during the term. */
export function classesOn(classes: ClassSlot[] | undefined, day: Date, semester?: Pick<SemesterRef, "start_date" | "end_date"> | null): ClassSlot[] {
  if (!classes?.length) return [];
  const key = ymd(day);
  if (semester && (key < semester.start_date || key > semester.end_date)) return [];
  const weekday = (day.getDay() + 6) % 7;
  return classes.filter((c) => c.weekday === weekday).sort((a, b) => clockMinutes(a.start_time) - clockMinutes(b.start_time));
}

/** Where a class is and who takes it, for labels: "LHC 304 · Nandini S B". */
export const classMeta = (c: ClassSlot) => [c.room, c.staff].filter(Boolean).join(" · ");
