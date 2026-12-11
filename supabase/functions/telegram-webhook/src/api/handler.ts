// Read-only HTTP API for the user's own log, authenticated by the key from Settings → API access.
import { systemDb } from "../db/index.ts";
import {
  API_MAX_DAYS_AGO,
  API_REQUESTS_PER_HOUR,
  bearerKey,
  API_MAX_DAYS,
  daysPayload,
  hashApiKey,
} from "../domain/api.ts";
import { dayStart } from "../domain/time.ts";

const json = (body: unknown, status = 200, headers: HeadersInit = {}) =>
  Response.json(body, {
    status,
    headers: { "cache-control": "no-store", ...headers },
  });

/**
 * `GET …/api/today`, `…/api/day?days_ago=N` (one day; 0 = today, the default) and
 * `…/api/days?days_ago=N&count=K` (`{ days: [...] }`, day N first, then older ones).
 */
export async function handleApi(req: Request): Promise<Response> {
  if (req.method !== "GET")
    return json({ error: "read only" }, 405, { allow: "GET" });
  const url = new URL(req.url);
  const route = url.pathname.split("/api/")[1];
  if (route !== "day" && route !== "today" && route !== "days")
    return json({ error: "not found" }, 404);

  const daysAgo =
    route === "today" ? 0 : Number(url.searchParams.get("days_ago") ?? 0);
  const count =
    route === "days" ? Number(url.searchParams.get("count") ?? 7) : 1;
  if (!Number.isInteger(count) || count < 1 || count > API_MAX_DAYS)
    return json({ error: `count must be 1 to ${API_MAX_DAYS}` }, 400);
  if (
    !Number.isInteger(daysAgo) ||
    daysAgo < 0 ||
    daysAgo + count - 1 > API_MAX_DAYS_AGO
  )
    return json(
      { error: `days_ago must be 0 to ${API_MAX_DAYS_AGO} (with count)` },
      400,
    );

  const key = bearerKey(req.headers.get("authorization"));
  if (!key) return json({ error: "invalid key" }, 401);
  const read = await systemDb().api.readMeals(
    await hashApiKey(key),
    API_REQUESTS_PER_HOUR,
    (u) => [
      dayStart(u.utcOffsetMinutes, daysAgo + count - 1),
      dayStart(u.utcOffsetMinutes, daysAgo - 1),
    ],
  );
  if (read.status === "invalid") return json({ error: "invalid key" }, 401);
  if (read.status === "limited")
    return json({ error: "rate limited" }, 429, { "retry-after": "600" });
  const days = daysPayload(read.user, daysAgo, count, read.meals);
  return json(route === "days" ? { days } : days[0]);
}
