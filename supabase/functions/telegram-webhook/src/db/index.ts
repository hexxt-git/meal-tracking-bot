import { systemRunner, userRunner } from "./client.ts";
export { ping } from "./client.ts";
import { agentRunsRepo } from "./repos/agent-runs.ts";
import { apiRepo } from "./repos/api.ts";
import { albumsRepo } from "./repos/albums.ts";
import { keysRepo } from "./repos/keys.ts";
import { limitsRepo } from "./repos/limits.ts";
import { mealsRepo } from "./repos/meals.ts";
import { mediaWaitsRepo } from "./repos/media-waits.ts";
import { messagesRepo } from "./repos/messages.ts";
import { notesRepo } from "./repos/notes.ts";
import { photosRepo } from "./repos/photos.ts";
import { remindersRepo } from "./repos/reminders.ts";
import { guardedRunner, runsRepo } from "./repos/runs.ts";
import { usageRepo } from "./repos/usage.ts";
import { usersRepo } from "./repos/users.ts";
import { weightsRepo } from "./repos/weights.ts";

export type { Meal, Note, User, Weight } from "./schema.ts";
export { Superseded } from "./repos/runs.ts";

/** Data access for one Telegram user. Every call runs under RLS as that user. */
export function userDb(tgId: number) {
  const run = userRunner(tgId);
  return {
    users: usersRepo(run, tgId),
    meals: mealsRepo(run),
    keys: keysRepo(run),
    limits: limitsRepo(run),
    albums: albumsRepo(run),
    usage: usageRepo(run),
    messages: messagesRepo(run),
    photos: photosRepo(run),
    weights: weightsRepo(run),
    notes: notesRepo(run),
    runs: runsRepo(run, tgId),
    agentRuns: agentRunsRepo(run),
    /** Meal, weight and note access for an assistant run that fails once `runId` no longer holds the run slot. */
    forRun: (runId: string, onSuperseded: () => void) => {
      const guarded = guardedRunner(run, tgId, runId, onSuperseded);
      return {
        meals: mealsRepo(guarded),
        weights: weightsRepo(guarded),
        notes: notesRepo(guarded),
      };
    },
  };
}

export type UserDb = ReturnType<typeof userDb>;

/** Data access for scheduled jobs that span users. Bypasses RLS, so it exposes only what those jobs need. */
export function systemDb() {
  return {
    reminders: remindersRepo(systemRunner),
    mediaWaits: mediaWaitsRepo(systemRunner),
    /** Starts without a user; each call switches to the key owner's RLS scope itself. */
    api: apiRepo(systemRunner),
  };
}
