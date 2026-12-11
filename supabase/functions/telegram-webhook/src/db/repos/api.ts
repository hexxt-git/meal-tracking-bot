import { and, asc, eq, gte, lt, sql } from "drizzle-orm";
import type { Run } from "../client.ts";
import { meals, User, users } from "../schema.ts";

export type ApiMeals =
  | { status: "invalid" }
  | { status: "limited" }
  | { status: "ok"; user: User; meals: (typeof meals.$inferSelect)[] };

/** API reads, each one transaction: few round trips, since every request pays for each of them. */
export function apiRepo(run: Run) {
  return {
    /**
     * Finds the user whose key hashes to `hash`, then as that user (RLS on) counts the request in the hourly `api`
     * bucket and reads the meals eaten in the range `range` gives for them, oldest first.
     */
    readMeals: (
      hash: string,
      maxPerHour: number,
      range: (user: User) => [Date, Date],
    ): Promise<ApiMeals> =>
      run(async (tx) => {
        const [user] = await tx
          .select()
          .from(users)
          .where(eq(users.apiTokenHash, hash));
        if (!user) return { status: "invalid" };
        // The same scoping as userRunner, in one statement.
        await tx.execute(
          sql`select set_config('app.tg_id', ${String(user.tgId)}, true), set_config('role', 'bot_user', true)`,
        );
        const [{ ok }] = await tx.execute<{ ok: boolean }>(
          sql`select app.rate_limit_hit('api', ${maxPerHour}, '1 hour') as ok`,
        );
        if (!ok) return { status: "limited" };
        const [from, to] = range(user);
        const rows = await tx
          .select()
          .from(meals)
          .where(and(gte(meals.eatenAt, from), lt(meals.eatenAt, to)))
          .orderBy(asc(meals.eatenAt));
        return { status: "ok", user, meals: rows };
      }),
  };
}
