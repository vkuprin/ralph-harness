import { describe, expect, test } from "bun:test";
import { type Count, atLimit, begin, ceiling, endRound, fixLeft, fixRound, giveBack, limit, sound, start } from "../../src/loop/count.ts";

/** `n` iterations begun. */
function ran(c: Count, n: number, maxIter: number): Count {
  for (let i = 0; i < n; i++) c = begin(c, maxIter);
  return c;
}

describe("the count against MAX_ITER", () => {
  test("an iteration is counted when it starts, up to the limit", () => {
    let c = start();
    expect(c).toEqual({ iter: 0, fixUsed: 0, roundStart: 0, cap: null });
    c = ran(c, 3, 3);
    expect(c.iter).toBe(3);
    expect(atLimit(c, 3)).toBe(true);
    expect(begin(c, 3)).toEqual(c);
  });
  test("MAX_ITER 0 or less starts nothing", () => {
    expect(atLimit(start(), 0)).toBe(true);
    expect(atLimit(start(), -5)).toBe(true);
    expect(begin(start(), -5).iter).toBe(0);
  });
  test("an iteration given back is not counted", () => {
    const c = giveBack(ran(start(), 2, 5));
    expect(c.iter).toBe(1);
    expect(atLimit(giveBack(ran(start(), 5, 5)), 5)).toBe(false);
  });
  test("nothing is given back that was not begun", () => {
    expect(giveBack(start())).toEqual(start());
  });
  test("the round that is not a PR_FIX_ITERS round ends without a count", () => {
    const c = ran(start(), 4, 9);
    expect(endRound(c)).toEqual(c);
  });
});

describe("the count against PR_FIX_ITERS", () => {
  test("a round runs to what the setting has left, on top of where the loop stood", () => {
    let c = fixRound(ran(start(), 3, 3), 2);
    expect(c).toEqual({ iter: 3, fixUsed: 0, roundStart: 3, cap: 5 });
    expect(limit(c, 3)).toBe(5);
    c = ran(c, 9, 3);
    expect(c.iter).toBe(5);
    c = endRound(c);
    expect(c).toEqual({ iter: 5, fixUsed: 2, roundStart: 5, cap: null });
    expect(fixLeft(c, 2)).toBe(0);
    expect(fixRound(c, 2)).toEqual(c);
  });
  test("a round that ran nothing still uses one, so it cannot repeat for ever", () => {
    let c = ran(start(), 1, 10);
    for (let round = 0; round < 3; round++) c = endRound(fixRound(c, 3));
    expect(c.fixUsed).toBe(3);
    expect(fixRound(c, 3)).toEqual(c);
  });
  test("a round counts what it ran when that is more than one", () => {
    let c = fixRound(ran(start(), 2, 10), 5);
    c = endRound(ran(c, 2, 10));
    expect(c.fixUsed).toBe(2);
    expect(fixLeft(c, 5)).toBe(3);
    c = fixRound(c, 5);
    expect(c.cap).toBe(7);
  });
  test("a limit's wait inside a round is given back, never below where the round began", () => {
    let c = fixRound(ran(start(), 2, 2), 1);
    c = giveBack(begin(c, 2));
    expect(c.iter).toBe(2);
    expect(giveBack(c).iter).toBe(2);
  });
  test("ending a round twice counts it once", () => {
    const c = endRound(ran(fixRound(start(), 4), 2, 0));
    expect(endRound(c)).toEqual(c);
  });
  test("PR_FIX_ITERS 0 or less starts no round", () => {
    expect(fixRound(start(), 0)).toEqual(start());
    expect(fixRound(start(), -1)).toEqual(start());
  });
});

// The proof (proofs/src/loop/count.dfy, NeverPastTheCeiling) says this for
// every order of steps. This walks some, so the claim is also seen to hold of
// the code as bun runs it.
describe("sound", () => {
  test("holds along any walk, and bounds the count", () => {
    let seed = 20240611;
    const next = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.floor(seed / 65536) % n;
    };
    for (let walk = 0; walk < 300; walk++) {
      const maxIter = next(9) - 2;
      const fixIters = next(6) - 1;
      let c = start();
      for (let step = 0; step < 80; step++) {
        const k = next(8);
        if (k < 4) c = begin(c, maxIter);
        else if (k < 6) c = giveBack(c);
        else if (k === 6) c = endRound(c);
        else c = fixRound(c, fixIters);
        expect(sound(c, maxIter, fixIters)).toBe(true);
        expect(c.iter).toBeLessThanOrEqual(ceiling(maxIter, fixIters));
        expect(c.fixUsed).toBeLessThanOrEqual(Math.max(fixIters, 0));
      }
    }
  });
});
