//@ backend dafny

// The waits that hold work no gate has judged yet, and so have a ceiling: the
// reviewer's wait on a limit (REVIEW_LIMIT_TRIES), and the wait for a pull
// request's checks (PR_MERGE_WAIT). Pure, and proven: the //@ lines are
// contracts Dafny checks through LemmaScript (`bun run prove`).
//
// What is bounded is the seconds the loop asks to wait, which is all a pure
// function can count. The seconds that go by are the timer's: a machine
// suspended in the middle of a nap wakes later than the nap was long.

/**
 * The pause before a limit is tried again: RATE_LIMIT_SLEEP, or its default
 * when the setting is 0 or less. Not an opt-out, as POLL_GAP_MAX is not: a
 * limit gives its iteration back, so with no pause `claude` is started back to
 * back for as long as the limit lasts, and MAX_ITER never ends it.
 */
export function limitPause(setting: number, byDefault: number): number {
  //@ contract The pause asked for before a limit is tried again is at least a second.
  //@ ensures \result >= 1
  //@ ensures setting >= 1 ==> \result === setting
  if (setting >= 1) return setting;
  return byDefault >= 1 ? byDefault : 1800;
}

/** How often the reviewer has hit a limit this iteration, and the seconds it has been asked to wait on it so far. */
export interface ReviewWait {
  tries: number;
  waited: number;
}

/**
 * What to do about the reviewer's limit: wait for the reset it names, nap and
 * ask again, or give up — the reset is past the ceiling, the tries are used
 * up, or one more nap would pass the ceiling.
 */
export type Hold = "reset" | "nap" | "past-ceiling" | "tried-out" | "waited-out";

export interface Held {
  wait: ReviewWait;
  hold: Hold;
  /** Seconds this hold waits: until the reset, or RATE_LIMIT_SLEEP; 0 when it gives up. */
  secs: number;
}

/** The longest the reviewer's limit is waited out: REVIEW_LIMIT_TRIES naps of RATE_LIMIT_SLEEP. */
export function reviewCeiling(limitTries: number, sleep: number): number {
  return limitTries * sleep;
}

/** The reviewer is asked again after this hold. */
export function goesOn(hold: Hold): boolean {
  return hold === "reset" || hold === "nap";
}

/**
 * The reviewer hit a limit again. `resetIn` is the seconds until the reset its
 * message names, or null when it names none this can read.
 */
export function onReviewLimit(w: ReviewWait, resetIn: number | null, limitTries: number, sleep: number): Held {
  //@ contract With a ceiling set, the seconds asked for never pass it, whichever way each limit is waited out.
  //@ ensures limitTries > 0 && sleep >= 0 && 0 <= w.waited && w.waited <= reviewCeiling(limitTries, sleep) ==> 0 <= \result.wait.waited && \result.wait.waited <= reviewCeiling(limitTries, sleep)
  //@ ensures \result.wait.tries === w.tries + 1
  //@ ensures \result.wait.waited === w.waited + \result.secs
  //@ ensures !goesOn(\result.hold) ==> \result.secs === 0
  //@ ensures \result.hold === "nap" ==> \result.secs === sleep && (limitTries > 0 ==> \result.wait.tries < limitTries)
  //@ ensures \result.hold === "reset" ==> resetIn !== null && \result.secs === Math.max(resetIn, 0)
  const tries = w.tries + 1;
  const ceiling = limitTries > 0;
  if (resetIn !== null) {
    const secs = resetIn > 0 ? resetIn : 0;
    if (ceiling && w.waited + secs > reviewCeiling(limitTries, sleep))
      return { wait: { tries, waited: w.waited }, hold: "past-ceiling", secs: 0 };
    return { wait: { tries, waited: w.waited + secs }, hold: "reset", secs };
  }
  if (ceiling && tries >= limitTries) return { wait: { tries, waited: w.waited }, hold: "tried-out", secs: 0 };
  // The tries alone are the ceiling only while every wait was a nap. After a
  // wait for a reset, the naps left could add up to nearly a second ceiling.
  if (ceiling && sleep > 0 && w.waited + sleep > reviewCeiling(limitTries, sleep))
    return { wait: { tries, waited: w.waited }, hold: "waited-out", secs: 0 };
  return { wait: { tries, waited: w.waited + sleep }, hold: "nap", secs: sleep };
}

/** How the wait for a pull request's checks is cut up: a look, then a nap of `poll` seconds, at most `naps` times. */
export interface MergeWait {
  poll: number;
  naps: number;
}

export function mergeWait(prMergeWait: number, prMergePoll: number): MergeWait {
  //@ contract The naps never add up to more than PR_MERGE_WAIT, and fall short of it by less than one poll.
  //@ ensures \result.poll >= 1 && \result.naps >= 0
  //@ ensures prMergePoll >= 1 ==> \result.poll === prMergePoll
  //@ ensures \result.naps * \result.poll <= Math.max(prMergeWait, 0)
  //@ ensures Math.max(prMergeWait, 0) < (\result.naps + 1) * \result.poll
  const poll = prMergePoll >= 1 ? prMergePoll : 30;
  return { poll, naps: Math.max(0, Math.floor(prMergeWait / poll)) };
}

/** After `napped` naps, the checks have had PR_MERGE_WAIT: give up instead of napping again. */
export function mergeWaitedOut(napped: number, w: MergeWait): boolean {
  //@ ensures \result === (napped >= w.naps)
  return napped >= w.naps;
}
