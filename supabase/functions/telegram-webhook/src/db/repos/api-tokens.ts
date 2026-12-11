import { eq } from "drizzle-orm";
import type { Run } from "../client.ts";
import { users } from "../schema.ts";

/** Finds whose API key a request carries; runs before any user context exists. */
export function apiTokensRepo(run: Run) {
  return {
    owner: (hash: string) =>
      run(
        async (tx) =>
          (
            await tx
              .select({ tgId: users.tgId })
              .from(users)
              .where(eq(users.apiTokenHash, hash))
          )[0]?.tgId ?? null,
      ),
  };
}
