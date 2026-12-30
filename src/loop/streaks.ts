//@ backend dafny

// The streaks an iteration's verdict moves, and what they decide: when the loop
// stops by itself (QUIET_STOP, ERROR_STOP), when a human hears it is stuck
// (ESCALATE_AFTER), and how long it waits after a failure. Pure, and proven:
// the //@ lines are contracts Dafny checks through LemmaScript (`bun run prove`).

/** What an iteration came to, as the streaks see it. */
export type Outcome = "kept" | "quiet" | "limit" | "failed" | "reverted";

export interface Streaks {
  /** Iterations in a row that changed nothing. */
  quiet: number;
  /** Iterations in a row that failed or were reverted. */
  trouble: number;
  /** Iterations in a row that timed out or crashed. */
  errors: number;
  /** Iterations in a row that waited out a limit. */
  limits: number;
}

export function fresh(): Streaks {
  return { quiet: 0, trouble: 0, errors: 0, limits: 0 };
}

/** The streaks after an iteration that came to `o`. */
export function tally(s: Streaks, o: Outcome): Streaks {
  //@ contract Every streak counts iterations in a row: an iteration of another kind starts it over, and a limit's wait, which is not an iteration, moves only its own.
  //@ ensures o === "kept" ==> \result === fresh()
  //@ ensures o === "quiet" ==> \result.quiet === s.quiet + 1 && \result.trouble === 0 && \result.errors === 0
  //@ ensures o === "limit" ==> \result.limits === s.limits + 1 && \result.quiet === s.quiet && \result.trouble === s.trouble && \result.errors === s.errors
  //@ ensures o === "failed" ==> \result.trouble === s.trouble + 1 && \result.errors === s.errors + 1 && \result.quiet === 0
  //@ ensures o === "reverted" ==> \result.trouble === s.trouble + 1 && \result.errors === 0 && \result.quiet === 0
  //@ ensures o !== "limit" ==> \result.limits === 0
  switch (o) {
    case "kept":
      return { quiet: 0, trouble: 0, errors: 0, limits: 0 };
    case "quiet":
      return { quiet: s.quiet + 1, trouble: 0, errors: 0, limits: 0 };
    case "limit":
      return { ...s, limits: s.limits + 1 };
    case "failed":
      return { quiet: 0, trouble: s.trouble + 1, errors: s.errors + 1, limits: 0 };
    case "reverted":
      return { quiet: 0, trouble: s.trouble + 1, errors: 0, limits: 0 };
  }
}

/** A PR_FIX_ITERS round starts the streaks over, or QUIET_STOP would end it before its first iteration. */
export function restart(s: Streaks): Streaks {
  //@ ensures \result.quiet === 0 && \result.trouble === 0 && \result.errors === 0 && \result.limits === s.limits
  return { quiet: 0, trouble: 0, errors: 0, limits: s.limits };
}

/** Why the loop stops after the iteration that left the streaks at `s`, or that it goes on. */
export type StopRule = "go" | "stop-quiet" | "stop-errors";

export function stopOn(s: Streaks, o: Outcome, quietStop: number, errorStop: number): StopRule {
  //@ contract The loop stops by itself only on a setting above 0, only after the kind of iteration that setting counts, and only once its streak has reached it.
  //@ ensures (\result === "stop-quiet") === (o === "quiet" && quietStop > 0 && s.quiet >= quietStop)
  //@ ensures (\result === "stop-errors") === (o === "failed" && errorStop > 0 && s.errors >= errorStop)
  if (o === "quiet" && quietStop > 0 && s.quiet >= quietStop) return "stop-quiet";
  if (o === "failed" && errorStop > 0 && s.errors >= errorStop) return "stop-errors";
  return "go";
}

/** The streak ESCALATE_AFTER names is reached with this iteration: said now, and not again while it grows. */
export function stuck(s: Streaks, escalateAfter: number): boolean {
  //@ ensures \result === (escalateAfter > 0 && s.trouble === escalateAfter)
  return escalateAfter > 0 && s.trouble === escalateAfter;
}

/** The pause after a failure: ERROR_SLEEP, doubled for each failure in a row after the first, up to an hour. */
export function troubleSleep(trouble: number, errorSleep: number): number {
  //@ contract Never more than an hour, never less than ERROR_SLEEP or an hour, and ERROR_SLEEP itself after a first failure.
  //@ ensures \result <= 3600
  //@ ensures errorSleep >= 0 ==> \result >= Math.min(errorSleep, 3600)
  //@ ensures trouble <= 1 ==> \result === Math.min(errorSleep, 3600)
  let s = errorSleep;
  for (let i = 1; i < trouble && s < 3600; i++) {
    //@ invariant i >= 1
    //@ invariant errorSleep >= 0 ==> s >= errorSleep
    //@ invariant trouble <= 1 ==> s === errorSleep
    //@ decreases trouble - i
    s *= 2;
  }
  return s > 3600 ? 3600 : s;
}
