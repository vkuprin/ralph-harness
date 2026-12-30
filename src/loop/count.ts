//@ backend dafny

// How the loop counts iterations against MAX_ITER and PR_FIX_ITERS. The loop
// holds one Count and changes it only through the steps below. Pure, and proven:
// the //@ lines are contracts Dafny checks through LemmaScript (`bun run prove`).
// Every step keeps `sound`, whatever order the steps come in, and a sound count
// is never past max(MAX_ITER, 0) + max(PR_FIX_ITERS, 0).
//
// What is counted is iterations, not agent runs: a run that ends in a limit, or
// that never started, gives its iteration back (`giveBack`), on purpose.

export interface Count {
  /** Iterations counted so far. */
  iter: number;
  /** Iterations PR_FIX_ITERS rounds have used. */
  fixUsed: number;
  /** `iter` when the round running now began. */
  roundStart: number;
  /** Where a PR_FIX_ITERS round ends; null outside one, where MAX_ITER is the end. */
  cap: number | null;
}

/** The most a count can reach: MAX_ITER, plus what PR_FIX_ITERS allows on top. */
export function ceiling(maxIter: number, fixIters: number): number {
  return Math.max(maxIter, 0) + Math.max(fixIters, 0);
}

/** What every step keeps, and what bounds the count. */
export function sound(c: Count, maxIter: number, fixIters: number): boolean {
  //@ contract A sound count is never past the ceiling, and a fix round never holds more than PR_FIX_ITERS has left.
  //@ ensures \result ==> c.iter <= ceiling(maxIter, fixIters)
  //@ ensures \result ==> 0 <= c.fixUsed && c.fixUsed <= Math.max(fixIters, 0)
  return (
    0 <= c.roundStart &&
    c.roundStart <= c.iter &&
    0 <= c.fixUsed &&
    c.fixUsed <= Math.max(fixIters, 0) &&
    (c.cap === null
      ? c.iter <= Math.max(maxIter, 0) + c.fixUsed
      : c.roundStart <= Math.max(maxIter, 0) + c.fixUsed &&
        c.roundStart < c.cap &&
        c.cap - c.roundStart <= fixIters - c.fixUsed &&
        c.iter <= c.cap)
  );
}

/** A loop that has counted nothing. */
export function start(): Count {
  //@ ensures forall(m: int, f: int, sound(\result, m, f))
  return { iter: 0, fixUsed: 0, roundStart: 0, cap: null };
}

/** The iteration the loop stops at: MAX_ITER, or the end of a PR_FIX_ITERS round. */
export function limit(c: Count, maxIter: number): number {
  return c.cap === null ? maxIter : c.cap;
}

/** Nothing more may start. */
export function atLimit(c: Count, maxIter: number): boolean {
  return c.iter >= limit(c, maxIter);
}

/** An iteration starts, and is counted. At the limit nothing starts and nothing is counted. */
export function begin(c: Count, maxIter: number): Count {
  //@ ensures forall(f: int, sound(c, maxIter, f) ==> sound(\result, maxIter, f))
  //@ ensures \result.iter === (atLimit(c, maxIter) ? c.iter : c.iter + 1)
  return atLimit(c, maxIter) ? c : { ...c, iter: c.iter + 1 };
}

/**
 * The iteration begun is not one: it waited out a limit, DONE_CMD said the job
 * was done before it ran, or the harness could not start it (PROMPT.md gone, a
 * worktree it could not clean). Never below where the round began.
 */
export function giveBack(c: Count): Count {
  //@ ensures forall(m: int, f: int, sound(c, m, f) ==> sound(\result, m, f))
  //@ ensures \result.iter === (c.iter > c.roundStart ? c.iter - 1 : c.iter)
  return c.iter > c.roundStart ? { ...c, iter: c.iter - 1 } : c;
}

/** PR_FIX_ITERS still to use. */
export function fixLeft(c: Count, fixIters: number): number {
  return fixIters - c.fixUsed;
}

/**
 * A round of iterations ended. A PR_FIX_ITERS round's are added to what the
 * setting has used, at least one each, so a round that ran none cannot repeat
 * for ever; and the round is over, so ending it twice counts it once.
 */
export function endRound(c: Count): Count {
  //@ ensures forall(m: int, f: int, sound(c, m, f) ==> sound(\result, m, f))
  //@ ensures c.cap === null ==> \result === c
  //@ ensures c.cap !== null ==> \result.cap === null && \result.fixUsed > c.fixUsed
  return c.cap === null ? c : { ...c, fixUsed: c.fixUsed + Math.max(1, c.iter - c.roundStart), roundStart: c.iter, cap: null };
}

/** The checks failed at the end: back to work, for what PR_FIX_ITERS has left. With nothing left, no round starts. */
export function fixRound(c: Count, fixIters: number): Count {
  //@ ensures forall(m: int, sound(c, m, fixIters) ==> sound(\result, m, fixIters))
  //@ ensures c.cap === null && fixLeft(c, fixIters) > 0 ==> \result.cap === c.iter + fixLeft(c, fixIters) && \result.roundStart === c.iter
  //@ ensures !(c.cap === null && fixLeft(c, fixIters) > 0) ==> \result === c
  return c.cap === null && fixLeft(c, fixIters) > 0 ? { ...c, roundStart: c.iter, cap: c.iter + fixLeft(c, fixIters) } : c;
}
