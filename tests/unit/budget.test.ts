import { describe, expect, test } from "bun:test";
import { charged, gapCap } from "../../src/lib/budget.ts";

describe("gapCap", () => {
  test("a tolerance is taken as it is", () => {
    expect(gapCap(1)).toBe(1);
    expect(gapCap(60)).toBe(60);
    expect(gapCap(900)).toBe(900);
  });
  test("0 or less is the default, never no cap", () => {
    expect(gapCap(0)).toBe(60);
    expect(gapCap(-5)).toBe(60);
  });
});

describe("charged", () => {
  test("a gap within the cap costs itself", () => {
    expect(charged(100, 100, 60)).toBe(0);
    expect(charged(100, 102, 60)).toBe(2);
    expect(charged(100, 160, 60)).toBe(60);
  });
  test("a suspend costs the cap and no more", () => {
    expect(charged(100, 161, 60)).toBe(60);
    expect(charged(100, 100 + 6 * 3600, 60)).toBe(60);
  });
  test("the clock set back costs nothing", () => {
    expect(charged(100, 99, 60)).toBe(0);
    expect(charged(100, -100000, 60)).toBe(0);
  });
  test("awake, the charges add up to now minus the start", () => {
    const readings = [1000, 1000, 1001, 1003, 1003, 1005, 1065];
    let elapsed = 0;
    for (let i = 1; i < readings.length; i++) elapsed += charged(readings[i - 1]!, readings[i]!, 60);
    expect(elapsed).toBe(readings.at(-1)! - readings[0]!);
  });
});
