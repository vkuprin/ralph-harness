import { describe, expect, test } from "bun:test";
import {
  type Frozen,
  type Gates,
  type Evidence,
  type Review,
  type Status,
  type Verify,
  failed,
  isKeep,
  isRevert,
  judged,
  judgedNothing,
  outcomeOf,
  passed,
  unasked,
  verdict,
} from "../../src/loop/verdict.ts";

const STATUSES: Status[] = [
  "keep",
  "keep:unreviewed",
  "quiet",
  "ratelimit",
  "timeout",
  "error",
  "revert:history",
  "revert:unclean",
  "revert:frozen",
  "revert:verify",
  "revert:constraint",
  "revert:review",
  "revert:review-unavailable",
];
const FROZEN: Frozen[] = ["none", "clean", "touched", "unchecked", "unasked"];
const VERIFY: Verify[] = ["none", "pass", "fail", "unasked"];
const REVIEW: Review[] = ["off", "accept", "reject", "constraint", "unavailable", "unasked"];

const gates = (frozen: Frozen, verify: Verify, review: Review): Gates => ({ frozen, verify, review });

/** A gated iteration that committed, with a whole history and a clean tree. */
const ran = (over: Partial<Evidence> = {}): Evidence => ({
  gated: true,
  history: true,
  clean: true,
  moved: true,
  timedOut: false,
  exitOk: true,
  limit: false,
  followed: false,
  gates: gates("none", "none", "off"),
  ...over,
});

describe("a status, by what it means", () => {
  // The loop and the CLI told a keep from a revert by the prefix. These say the
  // same of every status there is, so results.tsv reads as it did.
  test("isKeep and isRevert are the prefixes they replace", () => {
    for (const s of STATUSES) {
      expect(isKeep(s)).toBe(s.startsWith("keep"));
      expect(isRevert(s)).toBe(s.startsWith("revert:"));
      expect(judgedNothing(s)).toBe(["ratelimit", "timeout", "error"].includes(s));
    }
  });
  test("what the streaks count each as", () => {
    expect(STATUSES.map(outcomeOf)).toEqual([
      "kept",
      "kept",
      "quiet",
      "limit",
      "failed",
      "failed",
      "reverted",
      "reverted",
      "reverted",
      "reverted",
      "reverted",
      "reverted",
      "reverted",
    ]);
  });
});

describe("judged", () => {
  test("no gate at all is a keep", () => {
    expect(judged(gates("none", "none", "off"))).toBe("keep");
  });
  test("a frozen file touched, or a check git could not run, reverts whatever came after", () => {
    for (const f of ["touched", "unchecked"] as const)
      for (const v of VERIFY) for (const r of REVIEW) expect(judged(gates(f, v, r))).toBe("revert:frozen");
  });
  test("a failed VERIFY_CMD reverts whatever the reviewer would say", () => {
    for (const f of ["none", "clean"] as const) for (const r of REVIEW) expect(judged(gates(f, "fail", r))).toBe("revert:verify");
  });
  test("the reviewer's verdict", () => {
    expect(judged(gates("clean", "pass", "accept"))).toBe("keep");
    expect(judged(gates("clean", "pass", "reject"))).toBe("revert:review");
    expect(judged(gates("clean", "pass", "constraint"))).toBe("revert:constraint");
    expect(judged(gates("none", "none", "accept"))).toBe("keep");
    expect(judged(gates("none", "none", "reject"))).toBe("revert:review");
  });
  test("a reviewer with no verdict falls back to VERIFY_CMD, and with none reverts", () => {
    expect(judged(gates("clean", "pass", "unavailable"))).toBe("keep:unreviewed");
    expect(judged(gates("none", "pass", "unavailable"))).toBe("keep:unreviewed");
    expect(judged(gates("clean", "none", "unavailable"))).toBe("revert:review-unavailable");
  });
  test("a gate nobody asked never keeps", () => {
    expect(judged(unasked())).toBe("revert:frozen");
    expect(judged(gates("clean", "unasked", "accept"))).toBe("revert:verify");
    expect(judged(gates("clean", "pass", "unasked"))).toBe("revert:review-unavailable");
  });
  test("over every combination: kept exactly when every gate passed, and a failed gate reverts", () => {
    for (const f of FROZEN)
      for (const v of VERIFY)
        for (const r of REVIEW) {
          const g = gates(f, v, r);
          const s = judged(g);
          expect(isKeep(s)).toBe(passed(g));
          expect(isKeep(s) || isRevert(s)).toBe(true);
          if (failed(g)) expect(isRevert(s)).toBe(true);
        }
  });
});

describe("verdict", () => {
  test("with nothing committed, the agent's exit decides", () => {
    expect(verdict(ran({ moved: false }))).toBe("quiet");
    expect(verdict(ran({ moved: false, timedOut: true, exitOk: false, limit: true }))).toBe("timeout");
    expect(verdict(ran({ moved: false, exitOk: false, limit: true }))).toBe("ratelimit");
    expect(verdict(ran({ moved: false, exitOk: false }))).toBe("error");
  });
  test("a limit line is not a limit once something was committed", () => {
    expect(verdict(ran({ exitOk: false, limit: true }))).toBe("keep");
    expect(verdict(ran({ exitOk: false, limit: true, gates: gates("clean", "fail", "unasked") }))).toBe("revert:verify");
  });
  test("a branch the agent left comes before everything, then a tree that could not be cleaned", () => {
    expect(verdict(ran({ history: false, clean: false, moved: false, timedOut: true }))).toBe("revert:history");
    expect(verdict(ran({ clean: false, moved: false }))).toBe("revert:unclean");
    expect(verdict(ran({ clean: false }))).toBe("revert:unclean");
  });
  test("a HEAD that only followed BRANCH is quiet, and no gate judges it", () => {
    expect(verdict(ran({ followed: true, gates: unasked() }))).toBe("quiet");
  });
  test("the loop's own commits get the gates' verdict", () => {
    expect(verdict(ran({ gates: gates("clean", "pass", "accept") }))).toBe("keep");
    expect(verdict(ran({ gates: gates("touched", "unasked", "unasked") }))).toBe("revert:frozen");
    expect(verdict(ran({ gates: gates("none", "pass", "unavailable") }))).toBe("keep:unreviewed");
  });
  test("without WORKTREE a commit is kept and nothing is ever reset", () => {
    expect(verdict(ran({ gated: false, history: false, clean: false, gates: unasked() }))).toBe("keep");
    expect(verdict(ran({ gated: false, moved: false, gates: unasked() }))).toBe("quiet");
    expect(verdict(ran({ gated: false, moved: false, exitOk: false, gates: unasked() }))).toBe("error");
  });
});
