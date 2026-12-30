import { describe, expect, test } from "bun:test";
import {
  type Held,
  type ReviewWait,
  goesOn,
  limitPause,
  mergeWait,
  mergeWaitedOut,
  onReviewLimit,
  reviewCeiling,
} from "../../src/loop/waits.ts";

/** The reviewer hits a limit once per entry of `resets` (seconds to the reset named, or null), until it gives up. */
function holds(resets: (number | null)[], limitTries: number, sleep: number): Held[] {
  const out: Held[] = [];
  let w: ReviewWait = { tries: 0, waited: 0 };
  for (const r of resets) {
    const h = onReviewLimit(w, r, limitTries, sleep);
    out.push(h);
    w = h.wait;
    if (!goesOn(h.hold)) break;
  }
  return out;
}

const never = (n: number): null[] => Array.from({ length: n }, () => null);

describe("onReviewLimit", () => {
  test("with no reset time, REVIEW_LIMIT_TRIES tries and a nap between them", () => {
    const h = holds(never(20), 3, 1800);
    expect(h.map((x) => x.hold)).toEqual(["nap", "nap", "tried-out"]);
    expect(h.at(-1)!.wait).toEqual({ tries: 3, waited: 3600 });
  });
  test("REVIEW_LIMIT_TRIES 0 is no ceiling: it naps for ever", () => {
    const h = holds(never(50), 0, 1800);
    expect(h.every((x) => x.hold === "nap")).toBe(true);
    expect(holds([999999, 999999], 0, 1800).map((x) => x.hold)).toEqual(["reset", "reset"]);
  });
  test("a reset within the ceiling is waited for, and one past it gives up at once", () => {
    expect(onReviewLimit({ tries: 0, waited: 0 }, 5400, 3, 1800)).toEqual({ wait: { tries: 1, waited: 5400 }, hold: "reset", secs: 5400 });
    expect(onReviewLimit({ tries: 0, waited: 0 }, 5401, 3, 1800)).toEqual({ wait: { tries: 1, waited: 0 }, hold: "past-ceiling", secs: 0 });
    expect(onReviewLimit({ tries: 1, waited: 1800 }, 3601, 3, 1800).hold).toBe("past-ceiling");
  });
  test("a reset time just gone by waits nothing", () => {
    expect(onReviewLimit({ tries: 0, waited: 0 }, -30, 3, 1800).secs).toBe(0);
  });
  // The ceiling is REVIEW_LIMIT_TRIES x RATE_LIMIT_SLEEP seconds, whichever way
  // each limit is waited out. A reset wait followed by naps once went past it:
  // the naps were counted against the tries alone, so with the defaults a
  // 21,000s reset wait and ten naps held an unjudged commit for 39,000s.
  test("a reset wait and the naps after it stay under the one ceiling", () => {
    const h = holds([21000, ...never(20)], 12, 1800);
    const waited = h.at(-1)!.wait.waited;
    expect(waited).toBeLessThanOrEqual(reviewCeiling(12, 1800));
    expect(h.map((x) => x.hold)).toEqual(["reset", "waited-out"]);
  });
  // Proven for every setting (WithoutAResetTimeNothingChanges in waits.dfy):
  // the ceiling in seconds never ends a wait that read no reset time.
  test("without a reset time it gives up at the try it always did", () => {
    for (const tries of [1, 2, 3, 12])
      for (const sleep of [-5, 0, 1, 1800]) {
        const h = holds(never(40), tries, sleep);
        expect(h.map((x) => x.hold)).toEqual([...Array.from({ length: tries - 1 }, () => "nap" as const), "tried-out"]);
      }
  });
  test("naps before a reset count against it too", () => {
    expect(holds([null, null, 1801], 3, 1800).map((x) => x.hold)).toEqual(["nap", "nap", "past-ceiling"]);
  });
  test("whatever the limits say, the seconds waited never pass the ceiling", () => {
    let seed = 7;
    const next = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.floor(seed / 65536) % n;
    };
    for (let run = 0; run < 500; run++) {
      const tries = 1 + next(6);
      const sleep = next(4) * 600;
      const resets = Array.from({ length: 40 }, () => (next(2) ? null : next(5000) - 100));
      for (const h of holds(resets, tries, sleep)) {
        expect(h.wait.waited).toBeLessThanOrEqual(reviewCeiling(tries, sleep));
        expect(h.wait.waited).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe("mergeWait", () => {
  test("PR_MERGE_WAIT cut into polls, rounded down", () => {
    expect(mergeWait(1800, 30)).toEqual({ poll: 30, naps: 60 });
    expect(mergeWait(100, 30)).toEqual({ poll: 30, naps: 3 });
    expect(mergeWait(29, 30)).toEqual({ poll: 30, naps: 0 });
  });
  test("a poll of 0 or less is 30 seconds, and a wait of 0 or less is no nap", () => {
    expect(mergeWait(90, 0)).toEqual({ poll: 30, naps: 3 });
    expect(mergeWait(90, -7)).toEqual({ poll: 30, naps: 3 });
    expect(mergeWait(0, 30).naps).toBe(0);
    expect(mergeWait(-500, 30).naps).toBe(0);
  });
  test("the checks are looked at once more than they are napped for", () => {
    const w = mergeWait(100, 30);
    let napped = 0;
    let looks = 0;
    for (;;) {
      looks++;
      if (mergeWaitedOut(napped, w)) break;
      napped++;
    }
    expect(looks).toBe(4);
    expect(napped * w.poll).toBe(90);
  });
});

describe("limitPause", () => {
  // A limit gives its iteration back, so with no pause claude is started back
  // to back for as long as the limit lasts, and MAX_ITER never ends it.
  test("a setting of a second or more is the pause", () => {
    expect(limitPause(1, 1800)).toBe(1);
    expect(limitPause(1800, 1800)).toBe(1800);
    expect(limitPause(86400, 1800)).toBe(86400);
  });
  test("0 or less is the default, not no pause", () => {
    expect(limitPause(0, 1800)).toBe(1800);
    expect(limitPause(-5, 1800)).toBe(1800);
  });
  test("and a default that is no pause either is half an hour", () => {
    expect(limitPause(0, 0)).toBe(1800);
    expect(limitPause(-1, -1)).toBe(1800);
  });
  test("whatever it is handed, at least a second", () => {
    for (const setting of [-3600, -1, 0, 1, 2, 1800]) {
      for (const byDefault of [-1, 0, 1, 1800]) expect(limitPause(setting, byDefault)).toBeGreaterThanOrEqual(1);
    }
  });
});
