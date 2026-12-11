// Read-only API: keys and the JSON a request for a day returns.
import type { MealItem, Totals } from "./meal.ts";
import { sumTotals } from "./meal.ts";
import {
  dayStart,
  fmtOffset,
  localDayLabel,
  localIso,
  localTime,
} from "./time.ts";

export const API_KEY_PREFIX = "mt_";
/** Requests per key per hour. */
export const API_REQUESTS_PER_HOUR = 120;
/** Oldest day a request may reach (`?days_ago=` plus `count` - 1). */
export const API_MAX_DAYS_AGO = 30;
/** Days one `/days` request may return. */
export const API_MAX_DAYS = 14;

export async function hashApiKey(key: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(key),
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** A fresh random key (256 bits, base64url) and the hash to store. */
export async function newApiKey(): Promise<{ key: string; hash: string }> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const key =
    API_KEY_PREFIX +
    btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  return { key, hash: await hashApiKey(key) };
}

/** The key from `Authorization: Bearer <key>`, or null. */
export function bearerKey(header: string | null): string | null {
  const m = header?.match(/^Bearer\s+(\S+)$/i);
  return m && m[1].startsWith(API_KEY_PREFIX) ? m[1] : null;
}

type DayMeal = Totals & {
  id: string;
  eatenAt: Date;
  description: string;
  userNote: string | null;
  items: MealItem[];
};

type DayUser = {
  utcOffsetMinutes: number;
  targetKcal: number | null;
  targetProteinG: number | null;
  targetCarbsG: number | null;
  targetFatG: number | null;
  /** lose, maintain or gain: whether going over a goal is a miss or the point. */
  objective: string | null;
};

const macros = (t: Totals) => ({
  kcal: t.kcal,
  protein_g: t.proteinG,
  carbs_g: t.carbsG,
  fat_g: t.fatG,
});

/** One local day: goals, totals and meals (oldest first) with their items. `from` is the day's local midnight. */
export function dayPayload(user: DayUser, from: Date, meals: DayMeal[]) {
  const off = user.utcOffsetMinutes;
  return {
    date: localTime(from, off).slice(0, 10),
    label: localDayLabel(from, off),
    timezone: fmtOffset(off),
    offset_minutes: off,
    goals:
      user.targetKcal == null
        ? null
        : {
            kcal: user.targetKcal,
            protein_g: user.targetProteinG,
            carbs_g: user.targetCarbsG,
            fat_g: user.targetFatG,
            objective: user.objective,
          },
    totals: macros(sumTotals(meals)),
    meals: meals.map((m) => ({
      id: m.id,
      eaten_at: localIso(m.eatenAt, off),
      time: localTime(m.eatenAt, off).slice(11),
      description: m.description,
      note: m.userNote,
      ...macros(m),
      items: m.items.map((i) => ({
        name: i.name,
        portion: i.portion,
        kcal: i.kcal,
        protein_g: i.protein_g,
        carbs_g: i.carbs_g,
        fat_g: i.fat_g,
      })),
    })),
  };
}

/** Days `daysAgo` to `daysAgo + count - 1`, newest first, from meals covering all of them. */
export function daysPayload(
  user: DayUser,
  daysAgo: number,
  count: number,
  meals: DayMeal[],
  now = Date.now(),
) {
  const off = user.utcOffsetMinutes;
  return Array.from({ length: count }, (_, i) => {
    const from = dayStart(off, daysAgo + i, now);
    const to = dayStart(off, daysAgo + i - 1, now);
    return dayPayload(
      user,
      from,
      meals.filter((m) => m.eatenAt >= from && m.eatenAt < to),
    );
  });
}
