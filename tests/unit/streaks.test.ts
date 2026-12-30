import { describe, expect, test } from "bun:test";
import { type Outcome, type Streaks, fresh, restart, stopOn, stuck, tally, troubleSleep } from "../../src/loop/streaks.ts";

const walk = (...outcomes: Outcome[]): Streaks => outcomes.reduce(tally, fresh());

describe("tally", () => {
  test("a kept iteration clears every streak", () => {
    expect(walk("quiet", "failed", "reverted", "limit", "kept")).toEqual(fresh());
  });
  test("quiet counts what shipped nothing, and ends the trouble", () => {
    expect(walk("failed", "failed", "quiet")).toEqual({ quiet: 1, trouble: 0, errors: 0, limits: 0 });
    expect(walk("quiet", "quiet", "quiet").quiet).toBe(3);
  });
  // QUIET_STOP counts iterations in a row. The streak once outlived a revert
  // and a crash, so quiet, revert, quiet stopped a loop set to stop after two
  // silent iterations, on an agent that had just tried something.
  test("quiet iterations count in a row: a revert, a failure or a keep in between starts over", () => {
    expect(walk("quiet", "failed", "quiet").quiet).toBe(1);
    expect(walk("quiet", "reverted", "quiet").quiet).toBe(1);
    expect(walk("quiet", "kept", "quiet").quiet).toBe(1);
    expect(walk("quiet", "quiet", "reverted").quiet).toBe(0);
    expect(walk("quiet", "quiet", "failed").quiet).toBe(0);
  });
  test("a limit's wait is not an iteration, and does not break the row", () => {
    expect(walk("quiet", "limit", "quiet").quiet).toBe(2);
    expect(walk("failed", "limit", "failed").errors).toBe(2);
  });
  test("a timeout or a crash counts as trouble and as an error; a revert as trouble only", () => {
    expect(walk("failed", "failed")).toEqual({ quiet: 0, trouble: 2, errors: 2, limits: 0 });
    expect(walk("failed", "failed", "reverted")).toEqual({ quiet: 0, trouble: 3, errors: 0, limits: 0 });
  });
  test("a limit moves only its own streak, and anything else ends it", () => {
    expect(walk("quiet", "failed", "limit", "limit")).toEqual({ quiet: 0, trouble: 1, errors: 1, limits: 2 });
    for (const o of ["kept", "quiet", "failed", "reverted"] as const) expect(walk("limit", "limit", o).limits).toBe(0);
  });
});

describe("restart", () => {
  test("a fix round starts over, with a limit streak still running", () => {
    expect(restart({ quiet: 4, trouble: 3, errors: 2, limits: 1 })).toEqual({ quiet: 0, trouble: 0, errors: 0, limits: 1 });
  });
});

describe("stopOn", () => {
  test("QUIET_STOP stops on the quiet iteration that reaches it", () => {
    expect(stopOn(walk("quiet"), "quiet", 2, 0)).toBe("go");
    expect(stopOn(walk("quiet", "quiet"), "quiet", 2, 0)).toBe("stop-quiet");
  });
  test("0 turns a stop off", () => {
    expect(stopOn(walk("quiet", "quiet", "quiet"), "quiet", 0, 0)).toBe("go");
    expect(stopOn(walk("failed", "failed", "failed"), "failed", 0, 0)).toBe("go");
    expect(stopOn(walk("quiet"), "quiet", -1, -1)).toBe("go");
  });
  test("ERROR_STOP stops on the failure that reaches it, and a revert is not one", () => {
    expect(stopOn(walk("failed"), "failed", 0, 2)).toBe("go");
    expect(stopOn(walk("failed", "failed"), "failed", 0, 2)).toBe("stop-errors");
    expect(stopOn(walk("failed", "reverted"), "reverted", 0, 1)).toBe("go");
  });
  test("a streak that stands does not stop an iteration of another kind", () => {
    const s = walk("quiet", "quiet", "failed");
    expect(stopOn(s, "failed", 2, 0)).toBe("go");
    expect(stopOn(walk("quiet", "quiet", "limit"), "limit", 2, 0)).toBe("go");
  });
});

describe("stuck", () => {
  test("said when the streak reaches ESCALATE_AFTER, and not while it grows", () => {
    expect(stuck(walk("failed", "reverted"), 3)).toBe(false);
    expect(stuck(walk("failed", "reverted", "failed"), 3)).toBe(true);
    expect(stuck(walk("failed", "reverted", "failed", "failed"), 3)).toBe(false);
    expect(stuck(fresh(), 0)).toBe(false);
  });
});

describe("troubleSleep", () => {
  test("doubles for each failure in a row after the first, up to an hour", () => {
    expect([1, 2, 3, 4, 5, 6, 50].map((t) => troubleSleep(t, 300))).toEqual([300, 600, 1200, 2400, 3600, 3600, 3600]);
    expect(troubleSleep(0, 300)).toBe(300);
  });
  test("an ERROR_SLEEP past an hour is an hour", () => {
    expect(troubleSleep(1, 7200)).toBe(3600);
  });
  test("0 stays 0, however long the streak", () => {
    expect(troubleSleep(1000, 0)).toBe(0);
  });
});
