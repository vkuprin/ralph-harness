import { describe, expect, test } from "bun:test";
import { agentArgv, flagged, planGate, reviewerArgv, type AgentCall } from "../../src/loop/gate.ts";

const call: AgentCall = {
  planFirst: false,
  planMcp: "/l/.plan-mcp.json",
  dir: "/l",
  model: "opus",
  addDirs: [],
  liveSteer: false,
  settings: "/l/.agent-settings.json",
  deny: [],
};

describe("planGate", () => {
  test("the plan is approved and nothing else", () => {
    expect(planGate("ExitPlanMode")).toBe("allow");
    for (const tool of ["Bash", "Write", "exitplanmode", "ExitPlanMode ", "", "mcp__ralph__approve"]) expect(planGate(tool)).toBe("deny");
  });
});

describe("agentArgv", () => {
  test("the bare argv", () => {
    expect(agentArgv(call)).toEqual([
      "-p",
      "--dangerously-skip-permissions",
      "--add-dir",
      "/l",
      "--model",
      "opus",
      "--output-format",
      "json",
    ]);
  });
  test("every setting that adds words, in the order claude has always been given them", () => {
    expect(agentArgv({ ...call, addDirs: ["/a", "/b"], liveSteer: true, deny: ["Bash(git push:*)", "WebFetch"] })).toEqual([
      "-p",
      "--dangerously-skip-permissions",
      "--add-dir",
      "/l",
      "--model",
      "opus",
      "--add-dir",
      "/a",
      "--add-dir",
      "/b",
      "--settings",
      "/l/.agent-settings.json",
      "--disallowedTools",
      "Bash(git push:*)",
      "--disallowedTools",
      "WebFetch",
      "--output-format",
      "json",
    ]);
  });
  test("plan mode swaps the permission words and keeps the deny list", () => {
    expect(agentArgv({ ...call, planFirst: true, deny: ["WebFetch"] })).toEqual([
      "-p",
      "--permission-mode",
      "plan",
      "--allow-dangerously-skip-permissions",
      "--mcp-config",
      "/l/.plan-mcp.json",
      "--permission-prompt-tool",
      "mcp__ralph__approve",
      "--add-dir",
      "/l",
      "--model",
      "opus",
      "--disallowedTools",
      "WebFetch",
      "--output-format",
      "json",
    ]);
  });
  test("a deny pattern is a value even when it reads like a flag", () => {
    const argv = agentArgv({ ...call, deny: ["--dangerously-skip-permissions", ""] });
    expect(argv.slice(6, 10)).toEqual(["--disallowedTools", "--dangerously-skip-permissions", "--disallowedTools", ""]);
  });
});

describe("flagged", () => {
  test("one flag before each value", () => {
    expect(flagged("--x", [])).toEqual([]);
    expect(flagged("--x", ["a", "b", "c"])).toEqual(["--x", "a", "--x", "b", "--x", "c"]);
  });
});

describe("reviewerArgv", () => {
  test("read-only tools, whatever else is set", () => {
    expect(reviewerArgv("/l", "sonnet")).toEqual([
      "-p",
      "--restricted",
      "--tools",
      "Read,Grep,Glob",
      "--strict-mcp-config",
      "--permission-prompts",
      "none",
      "--add-dir",
      "/l",
      "--model",
      "sonnet",
      "--output-format",
      "json",
    ]);
  });
});
