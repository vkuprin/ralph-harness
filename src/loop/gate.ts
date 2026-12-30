//@ backend dafny

// The harness's side of what an agent may run: the answer PLAN_FIRST's approval
// tool gives, and the argv `claude` is started with. Pure, and proven: the //@
// lines are contracts Dafny checks through LemmaScript (`bun run prove`), so a
// change that drops a DENY pattern or lets a second tool through does not pass.
// That claude then enforces --disallowedTools and --tools is trusted, not proven.

export type PlanAnswer = "allow" | "deny";

/** PLAN_FIRST's approval tool: the plan is approved, and every other prompt is denied. */
export function planGate(tool: string): PlanAnswer {
  //@ contract Allows ExitPlanMode and nothing else.
  //@ ensures (\result === "allow") === (tool === "ExitPlanMode")
  return tool === "ExitPlanMode" ? "allow" : "deny";
}

/**
 * How the agent's permissions are set: no prompts at all, or with PLAN_FIRST
 * plan mode, with the harness's own tool answering the prompts.
 */
export function permArgs(planFirst: boolean, planMcp: string): string[] {
  //@ contract One of two fixed lists, every word of each; in plan mode the only word not the harness's own is the MCP config path.
  //@ ensures !planFirst ==> \result.length === 1 && \result[0] === "--dangerously-skip-permissions"
  //@ ensures planFirst ==> \result.length === 7 && \result[0] === "--permission-mode" && \result[1] === "plan"
  //@ ensures planFirst ==> \result[2] === "--allow-dangerously-skip-permissions" && \result[3] === "--mcp-config"
  //@ ensures planFirst ==> \result[4] === planMcp && \result[5] === "--permission-prompt-tool" && \result[6] === "mcp__ralph__approve"
  //@ ensures planFirst ==> forall(k, 0 <= k && k < 7 && k !== 4 ==> \result[k] !== "--dangerously-skip-permissions")
  return planFirst
    ? [
        "--permission-mode",
        "plan",
        "--allow-dangerously-skip-permissions",
        "--mcp-config",
        planMcp,
        "--permission-prompt-tool",
        "mcp__ralph__approve",
      ]
    : ["--dangerously-skip-permissions"];
}

/** `flag` before each of `values`, in order. */
export function flagged(flag: string, values: string[]): string[] {
  //@ contract Every value appears, in order, each directly after the flag.
  //@ lemma-ensures
  //@ decreases values.length
  //@ ensures \result.length === 2 * values.length
  //@ ensures forall(k, 0 <= k && k < values.length ==> \result[2 * k] === flag && \result[2 * k + 1] === values[k])
  if (values.length === 0) return [];
  return [flag, values[0]!, ...flagged(flag, values.slice(1))];
}

/** The hook settings LIVE_STEER adds. */
export function steerArgs(liveSteer: boolean, settings: string): string[] {
  //@ ensures \result.length === (liveSteer ? 2 : 0)
  //@ ensures liveSteer ==> \result[0] === "--settings" && \result[1] === settings
  return liveSteer ? ["--settings", settings] : [];
}

export interface AgentCall {
  planFirst: boolean;
  /** The MCP config that names the approval tool, read only with planFirst. */
  planMcp: string;
  dir: string;
  model: string;
  addDirs: string[];
  liveSteer: boolean;
  /** The settings file that names the steer hook, read only with liveSteer. */
  settings: string;
  deny: string[];
}

/** Where the DENY patterns start in the agent's argv. */
export function denyAt(a: AgentCall): number {
  return 5 + permArgs(a.planFirst, a.planMcp).length + 2 * a.addDirs.length + steerArgs(a.liveSteer, a.settings).length;
}

/** The argv of an iteration's `claude`, after the command itself. */
export function agentArgv(a: AgentCall): string[] {
  //@ contract Every word of the argv is fixed: the permission list whole and directly after -p, every DENY pattern as --disallowedTools, and every word from the config directly after a flag the harness wrote.
  //@ ensures \result.length === denyAt(a) + 2 * a.deny.length + 2
  //@ ensures \result[0] === "-p"
  //@ ensures forall(k, 0 <= k && k < permArgs(a.planFirst, a.planMcp).length ==> \result[1 + k] === permArgs(a.planFirst, a.planMcp)[k])
  //@ ensures \result[1 + permArgs(a.planFirst, a.planMcp).length] === "--add-dir" && \result[2 + permArgs(a.planFirst, a.planMcp).length] === a.dir
  //@ ensures \result[3 + permArgs(a.planFirst, a.planMcp).length] === "--model" && \result[4 + permArgs(a.planFirst, a.planMcp).length] === a.model
  //@ ensures forall(k, 0 <= k && k < a.addDirs.length ==> \result[5 + permArgs(a.planFirst, a.planMcp).length + 2 * k] === "--add-dir" && \result[6 + permArgs(a.planFirst, a.planMcp).length + 2 * k] === a.addDirs[k])
  //@ ensures a.liveSteer ==> \result[denyAt(a) - 2] === "--settings" && \result[denyAt(a) - 1] === a.settings
  //@ ensures !a.planFirst ==> \result[1] === "--dangerously-skip-permissions"
  //@ ensures a.planFirst ==> \result[1] === "--permission-mode" && \result[2] === "plan" && \result[6] === "--permission-prompt-tool" && \result[7] === "mcp__ralph__approve"
  //@ ensures forall(k, 0 <= k && k < a.deny.length ==> \result[denyAt(a) + 2 * k] === "--disallowedTools" && \result[denyAt(a) + 2 * k + 1] === a.deny[k])
  //@ ensures \result[\result.length - 2] === "--output-format" && \result[\result.length - 1] === "json"
  return [
    "-p",
    ...permArgs(a.planFirst, a.planMcp),
    "--add-dir",
    a.dir,
    "--model",
    a.model,
    ...flagged("--add-dir", a.addDirs),
    ...steerArgs(a.liveSteer, a.settings),
    ...flagged("--disallowedTools", a.deny),
    "--output-format",
    "json",
  ];
}

/** The argv of the reviewer's `claude`: read-only tools, no MCP servers, nobody to ask. */
export function reviewerArgv(dir: string, model: string): string[] {
  //@ contract Every word of the argv is fixed but the directory and the model: the reviewer is given Read, Grep and Glob and no way to be granted more, whatever the config says.
  //@ ensures \result.length === 13
  //@ ensures \result[0] === "-p" && \result[11] === "--output-format" && \result[12] === "json"
  //@ ensures \result[1] === "--restricted" && \result[2] === "--tools" && \result[3] === "Read,Grep,Glob"
  //@ ensures \result[4] === "--strict-mcp-config" && \result[5] === "--permission-prompts" && \result[6] === "none"
  //@ ensures \result[7] === "--add-dir" && \result[8] === dir && \result[9] === "--model" && \result[10] === model
  return [
    "-p",
    "--restricted",
    "--tools",
    "Read,Grep,Glob",
    "--strict-mcp-config",
    "--permission-prompts",
    "none",
    "--add-dir",
    dir,
    "--model",
    model,
    "--output-format",
    "json",
  ];
}
