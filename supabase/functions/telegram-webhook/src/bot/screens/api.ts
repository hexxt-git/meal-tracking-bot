// Settings → API access: a read-only key for the user's own apps and widgets.
import { apiBaseUrl } from "../../config.ts";
import { API_REQUESTS_PER_HOUR, newApiKey } from "../../domain/api.ts";
import { localDayLabel } from "../../domain/time.ts";
import { esc } from "../../telegram/api.ts";
import type { Ctx } from "../context.ts";
import { btn, Reply, View } from "../ui.ts";

/** `key` is a key just created: shown in this view only, never again. */
export function apiView(ctx: Ctx, key?: string): View {
  const u = ctx.user;
  const base = apiBaseUrl();
  const has = u.apiTokenHash != null;
  const status = key
    ? `<b>Your key</b> (copy it now, it isn't shown again):\n<code>${esc(key)}</code>`
    : has
      ? `A key is active${u.apiTokenCreatedAt ? `, created ${localDayLabel(u.apiTokenCreatedAt, u.utcOffsetMinutes)}` : ""}. Lost it? Create a new one; the old one stops working.`
      : "No key yet.";
  const url = base
    ? `URL: <code>${esc(base)}/today</code>\nOther days: <code>${esc(base)}/day?days_ago=1</code>`
    : "";
  return {
    text: `<b>API access</b>

Read-only access to your log for your own apps and widgets: a day's meals, items, totals and goals as JSON. Nothing can be changed through it. Up to ${API_REQUESTS_PER_HOUR} requests an hour.

${url}
Send the key as the header <code>Authorization: Bearer &lt;key&gt;</code>.

${status}`,
    keyboard: [
      [
        btn(has ? "New key" : "Create key", "api:new"),
        ...(has ? [btn("Turn off", "api:rm")] : []),
      ],
      [btn("‹ Settings", "set")],
    ],
  };
}

/** `api` shows the screen, `api:new` replaces the key, `api:rm` removes it. */
export async function apiAction(ctx: Ctx, [action]: string[]): Promise<Reply> {
  if (action === "new") {
    const { key, hash } = await newApiKey();
    ctx.user = await ctx.db.users.update({
      apiTokenHash: hash,
      apiTokenCreatedAt: new Date(),
    });
    return { view: apiView(ctx, key), toast: "Key created" };
  }
  if (action === "rm") {
    ctx.user = await ctx.db.users.update({
      apiTokenHash: null,
      apiTokenCreatedAt: null,
    });
    return { view: apiView(ctx), toast: "API access off" };
  }
  return { view: apiView(ctx) };
}
