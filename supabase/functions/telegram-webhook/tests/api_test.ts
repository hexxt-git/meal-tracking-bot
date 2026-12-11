import "./support/env.ts";
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { apiAction } from "../src/bot/screens/api.ts";
import {
  bearerKey,
  dayPayload,
  daysPayload,
  hashApiKey,
  newApiKey,
} from "../src/domain/api.ts";
import { buttons, fakeCtx, goals, meal, user } from "./support/fakes.ts";

Deno.test(
  "new keys are random, prefixed and stored only as their hash",
  async () => {
    const a = await newApiKey();
    const b = await newApiKey();
    assert(a.key.startsWith("mt_") && a.key.length > 40);
    assert(a.key !== b.key);
    assertEquals(a.hash, await hashApiKey(a.key));
    assert(!a.hash.includes(a.key));
  },
);

Deno.test("only a well-formed bearer header yields a key", () => {
  assertEquals(bearerKey("Bearer mt_abc"), "mt_abc");
  assertEquals(bearerKey("bearer mt_abc"), "mt_abc");
  assertEquals(bearerKey("Bearer sk-abc"), null);
  assertEquals(bearerKey("mt_abc"), null);
  assertEquals(bearerKey(null), null);
});

Deno.test("day payload has local times, totals, goals and items", () => {
  const from = new Date("2026-12-10T21:00:00Z");
  const m = meal({
    eatenAt: new Date("2026-12-11T09:30:00Z"),
    description: "Eggs",
    kcal: 200,
    proteinG: 14,
    carbsG: 1,
    fatG: 15,
    items: [
      {
        name: "Egg",
        portion: "2",
        kcal: 200,
        protein_g: 14,
        carbs_g: 1,
        fat_g: 15,
      },
    ],
  });
  const p = dayPayload(user({ utcOffsetMinutes: 180, ...goals }), from, [
    m,
    { ...m, id: "b", kcal: 100, proteinG: 6 },
  ]);
  assertEquals(p.date, "2026-12-11");
  assertEquals(p.timezone, "UTC+03:00");
  assertEquals(p.meals[0].time, "12:30");
  assertEquals(p.totals.kcal, 300);
  assertEquals(p.totals.protein_g, 20);
  assertEquals(p.goals?.kcal, goals.targetKcal);
  assertEquals(p.meals[0].items[0].name, "Egg");
  assertEquals(dayPayload(user(), from, []).goals, null);
});

Deno.test(
  "API access screen shows a new key once, then only its status",
  async () => {
    const { ctx, state } = fakeCtx();
    const off = await apiAction(ctx, []);
    assertStringIncludes(off.view!.text, "No key yet");
    assert(buttons(off.view!).flat().includes("api:new"));

    const created = await apiAction(ctx, ["new"]);
    const key = created.view!.text.match(/<code>(mt_[^<]+)<\/code>/)?.[1];
    assert(key);
    assertEquals(state.user.apiTokenHash, await hashApiKey(key));

    const later = await apiAction(ctx, []);
    assert(!later.view!.text.includes(key));
    assertStringIncludes(later.view!.text, "A key is active");

    await apiAction(ctx, ["rm"]);
    assertEquals(state.user.apiTokenHash, null);
  },
);

Deno.test("days payload splits meals into local days, newest first", () => {
  const now = Date.parse("2026-12-11T12:00:00Z");
  const u = user({ utcOffsetMinutes: 60 });
  const at = (iso: string) => meal({ eatenAt: new Date(iso), kcal: 100 });
  const days = daysPayload(
    u,
    0,
    3,
    [
      at("2026-12-09T10:00:00Z"),
      at("2026-12-10T23:30:00Z"),
      at("2026-12-11T08:00:00Z"),
      at("2026-12-11T09:00:00Z"),
    ],
    now,
  );
  assertEquals(
    days.map((d) => [d.date, d.meals.length]),
    [
      ["2026-12-11", 3],
      ["2026-12-10", 0],
      ["2026-12-09", 1],
    ],
  );
  assertEquals(days[0].offset_minutes, 60);
});
