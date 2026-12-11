// Read-only HTTP API for the user's own log, authenticated by the key from Settings → API access.
import { systemDb } from "../db/index.ts";
import {
  API_MAX_DAYS_AGO,
  API_REQUESTS_PER_HOUR,
  bearerKey,
  dayPayload,
  hashApiKey,
} from "../domain/api.ts";
import { dayStart } from "../domain/time.ts";

const json = (body: unknown, status = 200, headers: HeadersInit = {}) =>
  Response.json(body, {
    status,
    headers: { "cache-control": "no-store", ...headers },
  });

/** `GET …/api/day?days_ago=N` (0 = today, the default). `…/api/today` is the same with N = 0. */
export async function handleApi(req: Request): Promise<Response> {
  if (req.method !== "GET")
    return json({ error: "read only" }, 405, { allow: "GET" });
  const url = new URL(req.url);
  const route = url.pathname.split("/api/")[1];
  if (route !== "day" && route !== "today")
    return json({ error: "not found" }, 404);

  const daysAgo =
    route === "today" ? 0 : Number(url.searchParams.get("days_ago") ?? 0);
  if (!Number.isInteger(daysAgo) || daysAgo < 0 || daysAgo > API_MAX_DAYS_AGO)
    return json({ error: `days_ago must be 0 to ${API_MAX_DAYS_AGO}` }, 400);

  const key = bearerKey(req.headers.get("authorization"));
  if (!key) return json({ error: "invalid key" }, 401);
  const day = await systemDb().api.readDay(
    await hashApiKey(key),
    API_REQUESTS_PER_HOUR,
    (u) => [
      dayStart(u.utcOffsetMinutes, daysAgo),
      dayStart(u.utcOffsetMinutes, daysAgo - 1),
    ],
  );
  if (day.status === "invalid") return json({ error: "invalid key" }, 401);
  if (day.status === "limited")
    return json({ error: "rate limited" }, 429, { "retry-after": "600" });
  return json(
    dayPayload(
      day.user,
      dayStart(day.user.utcOffsetMinutes, daysAgo),
      day.meals,
    ),
  );
}
