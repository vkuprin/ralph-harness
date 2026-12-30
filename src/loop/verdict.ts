//@ backend dafny

import type { Outcome } from "./streaks.ts";

// The verdict on an iteration, as a function of what git and the gates found.
// The loop gathers the facts and words the reason; the status in results.tsv
// comes from `verdict` alone. Pure, and proven: the //@ lines are contracts
// Dafny checks through LemmaScript (`bun run prove`).
//
// The loop does not ask every gate every time: a gate after one that failed is
// not asked, and neither is anything once the history is gone. What it did not
// ask is left at "unasked" or false, and the contracts on `judged` and `verdict`
// say that is sound: where the loop stops asking, the verdict is already fixed.

/** The status column of results.tsv. An interface: these strings do not change. */
export type Status =
  | "keep"
  | "keep:unreviewed"
  | "quiet"
  | "ratelimit"
  | "timeout"
  | "error"
  | "revert:history"
  | "revert:unclean"
  | "revert:frozen"
  | "revert:verify"
  | "revert:constraint"
  | "revert:review"
  | "revert:review-unavailable";

/** The commits stay on the branch. */
export function isKeep(s: Status): boolean {
  return s === "keep" || s === "keep:unreviewed";
}

/** The branch is reset to where the iteration started. */
export function isRevert(s: Status): boolean {
  return (
    s === "revert:history" ||
    s === "revert:unclean" ||
    s === "revert:frozen" ||
    s === "revert:verify" ||
    s === "revert:constraint" ||
    s === "revert:review" ||
    s === "revert:review-unavailable"
  );
}

/** No gate saw this iteration: it waited out a limit, timed out or crashed, with nothing committed. */
export function judgedNothing(s: Status): boolean {
  return s === "ratelimit" || s === "timeout" || s === "error";
}

/** What the streaks count an iteration as. */
export function outcomeOf(s: Status): Outcome {
  //@ ensures (\result === "kept") === isKeep(s)
  //@ ensures (\result === "reverted") === isRevert(s)
  //@ ensures (\result === "limit") === (s === "ratelimit")
  //@ ensures (\result === "failed") === (s === "timeout" || s === "error")
  //@ ensures (\result === "quiet") === (s === "quiet")
  if (isKeep(s)) return "kept";
  if (isRevert(s)) return "reverted";
  if (s === "ratelimit") return "limit";
  if (s === "quiet") return "quiet";
  return "failed";
}

/** The frozen-file check. "none": FROZEN is empty. "unchecked": git could not run it. */
export type Frozen = "none" | "clean" | "touched" | "unchecked" | "unasked";
/** VERIFY_CMD. "none": there is none. */
export type Verify = "none" | "pass" | "fail" | "unasked";
/** The reviewer. "off": no REVIEW. "constraint": rejected on a hard constraint. "unavailable": it gave no verdict. */
export type Review = "off" | "accept" | "reject" | "constraint" | "unavailable" | "unasked";

/** What the gates found, in the order they are asked. */
export interface Gates {
  frozen: Frozen;
  verify: Verify;
  review: Review;
}

/** No gate asked yet. */
export function unasked(): Gates {
  return { frozen: "unasked", verify: "unasked", review: "unasked" };
}

/** Every gate that exists was asked, and none of them failed. */
export function passed(g: Gates): boolean {
  return (
    (g.frozen === "none" || g.frozen === "clean") &&
    (g.verify === "none" || g.verify === "pass") &&
    (g.review === "off" || g.review === "accept" || (g.review === "unavailable" && g.verify === "pass"))
  );
}

/** A gate said no. */
export function failed(g: Gates): boolean {
  return g.frozen === "touched" || g.frozen === "unchecked" || g.verify === "fail" || g.review === "reject" || g.review === "constraint";
}

/** The gates' verdict on commits the loop made. */
export function judged(g: Gates): Status {
  //@ contract Kept only when every gate that exists was asked and none failed; a gate left unasked never keeps.
  //@ ensures isKeep(\result) === passed(g)
  //@ ensures !isKeep(\result) ==> isRevert(\result)
  //@ ensures failed(g) ==> isRevert(\result)
  //@ ensures \result === "keep:unreviewed" ==> g.verify === "pass" && g.review === "unavailable"
  //@ ensures g.frozen === "touched" || g.frozen === "unchecked" ==> \result === "revert:frozen"
  //@ ensures (g.frozen === "none" || g.frozen === "clean") && g.verify === "fail" ==> \result === "revert:verify"
  if (g.frozen !== "none" && g.frozen !== "clean") return "revert:frozen";
  if (g.verify !== "none" && g.verify !== "pass") return "revert:verify";
  if (g.review === "off" || g.review === "accept") return "keep";
  if (g.review === "constraint") return "revert:constraint";
  if (g.review === "reject") return "revert:review";
  // The reviewer gave no verdict. VERIFY_CMD passing is then the gate; with
  // none, the reviewer was the only one, and unjudged work does not ship.
  if (g.review === "unavailable" && g.verify === "pass") return "keep:unreviewed";
  return "revert:review-unavailable";
}

/** What an iteration left behind, as git and the agent's exit say it. */
export interface Evidence {
  /** WORKTREE: the loop's commits are gated. Off, there are no gates and nothing is ever reset. */
  gated: boolean;
  /** HEAD is still ralph/<name>, with the commit the iteration started on in its history. */
  history: boolean;
  /** Nothing uncommitted is left that could not be thrown away. */
  clean: boolean;
  /** HEAD is not where the iteration started. */
  moved: boolean;
  timedOut: boolean;
  /** The agent exited 0. */
  exitOk: boolean;
  /** One of the agent's last lines reads as a limit. Read only when it exited non-zero with HEAD unmoved. */
  limit: boolean;
  /** HEAD moved only onto commits BRANCH already holds: a human's merge, not the loop's work. */
  followed: boolean;
  gates: Gates;
}

/** The iteration's row in results.tsv. */
export function verdict(r: Evidence): Status {
  //@ contract A keep is a commit of the loop's own that passed every gate there is. Nothing is reset outside the worktree. A limit is read only from an agent that failed with nothing committed.
  //@ ensures isKeep(\result) ==> r.moved && (r.gated ==> r.history && r.clean && !r.followed && passed(r.gates))
  //@ ensures \result === "keep:unreviewed" ==> r.gated && r.gates.verify === "pass" && r.gates.review === "unavailable"
  //@ ensures isRevert(\result) ==> r.gated
  //@ ensures r.gated && r.history && r.clean && r.moved && !r.followed && failed(r.gates) ==> isRevert(\result)
  //@ ensures \result === "ratelimit" ==> !r.moved && !r.timedOut && !r.exitOk && r.limit
  //@ ensures r.gated && !r.history ==> \result === "revert:history"
  //@ ensures r.gated && r.history && !r.clean ==> \result === "revert:unclean"
  if (r.gated && !r.history) return "revert:history";
  if (r.gated && !r.clean) return "revert:unclean";
  if (!r.moved) {
    if (r.timedOut) return "timeout";
    if (!r.exitOk) return r.limit ? "ratelimit" : "error";
    return "quiet";
  }
  if (!r.gated) return "keep";
  if (r.followed) return "quiet";
  return judged(r.gates);
}
