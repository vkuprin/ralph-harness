<p align="center">
  <img src="./assets/readme/hero.svg" width="100%" alt="ralph: a Ralph loop for Claude Code that runs for days. Every iteration is a fresh claude -p, and git, not the model, decides what shipped.">
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@vkuprin/ralph-harness"><img src="https://img.shields.io/npm/v/@vkuprin/ralph-harness?style=flat-square&logo=npm&label=npm&labelColor=0F1115&color=CB3837" alt="npm version"></a>
  <a href="https://github.com/vkuprin/homebrew-tap"><img src="https://img.shields.io/github/v/release/vkuprin/ralph-harness?style=flat-square&logo=homebrew&label=homebrew&labelColor=0F1115&color=FBB040" alt="Homebrew: vkuprin/tap/ralph"></a>
  <a href="https://github.com/vkuprin/ralph-harness/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/vkuprin/ralph-harness/test.yml?branch=main&style=flat-square&label=test&labelColor=0F1115" alt="test"></a>
  <a href="https://bun.sh"><img src="https://img.shields.io/badge/runs_on-bun-F4EFE6?style=flat-square&logo=bun&labelColor=0F1115" alt="runs on bun"></a>
  <img src="https://img.shields.io/badge/dependencies-0-46D39A?style=flat-square&labelColor=0F1115" alt="zero runtime dependencies">
  <a href="LICENSE"><img src="https://img.shields.io/npm/l/@vkuprin/ralph-harness?style=flat-square&labelColor=0F1115&color=8B93A1" alt="license"></a>
</p>

<p align="center">
  <a href="#why-not-a-bash-loop">Why</a> ·
  <a href="#install">Install</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#real-runs">Real runs</a> ·
  <a href="#commands">Commands</a> ·
  <a href="#options">Options</a> ·
  <a href="#safety">Safety</a>
</p>

A Ralph loop for Claude Code that runs for days. Every iteration is a fresh
`claude -p` that reads the job from `PROMPT.md` and its own notes from
`PROGRESS.md`, does some work and commits. Then git and your own commands decide
whether that commit ships. What the model says about its work never counts.

Needs `bun`, `git` and the `claude` CLI. macOS, Linux and [Windows](#windows).
No npm dependencies.

## Why not a bash loop

The original Ralph is one line of bash,
`while :; do cat PROMPT.md | claude -p; done`, and it works. What goes wrong
when it runs for a day, and what ralph does instead:

- **A bad commit lands like a good one.** Git, your `VERIFY_CMD`, `FROZEN` and a
  reviewer that can't write decide what ships. A commit that fails is reset and
  kept under `refs/ralph/<name>/`. The agent's account of its own work never
  counts.
- **It works in your checkout and pushes where it likes.** Each loop has its own
  worktree and branch, only the harness pushes, and the whole run is one pull
  request, not one per iteration.
- **The notes file grows until it fills the prompt.** `PROGRESS.md` is trimmed to
  its last entries and capped in bytes before it goes in.
- **A usage limit turns it into a tight loop of failed runs.** The limit is
  waited out and doesn't count toward `MAX_ITER`. A rate-limited reviewer is
  retried only up to a ceiling, because the commit it holds is ungated.
- **The laptop sleeps, and a timeout kills a healthy agent on wake.** A timeout
  counts the seconds the machine was awake: a sleep costs it one `POLL_GAP_MAX`
  (a minute), however long it lasted.
- **Ctrl-C leaves its test servers running.** `ralph stop` stops them too.

Claude Code's `/loop` and the `ralph-loop` plugin repeat inside one session, so
the context window fills. Every ralph iteration is a new `claude -p` process.

## How it works

<p align="center">
  <img src="./assets/readme/loop.svg" width="100%" alt="One iteration: read PROMPT.md and PROGRESS.md, run a fresh claude -p that commits in its own worktree, then the harness gates the commit with FROZEN, VERIFY_CMD and a read-only reviewer. A kept commit is pushed to the pull request, a failed one is reset and saved in refs/ralph/. Only files carry over to the next iteration.">
</p>

- Every iteration is a new `claude -p` reading `PROMPT.md` and `PROGRESS.md`. It
  commits and rewrites `PROGRESS.md`; nothing else carries over.
- The agent never pushes. The harness checks each new commit (`FROZEN`,
  `VERIFY_CMD`, reviewer), resets the ones that fail, and pushes the rest.
- An iteration that ships nothing makes the loop wait longer, not stop, unless
  `QUIET_STOP` says so.
- A usage limit is waited out and doesn't count toward `MAX_ITER`.
- `ralph stop` stops the loop right away, together with any tests or servers
  the agent started. When the loop itself was killed outright (`kill -9`, a
  crash), it stops the agent the loop left running (not on Windows yet).

## Real runs

On October 1 and 2 a loop worked on this repository for 17 hours, with the whole
suite (`bun run check`) as its `VERIFY_CMD`: 40 iterations, 38 kept, 1 reset when
the suite went red, 1 with nothing left to do. The run is one pull request,
[#12](https://github.com/vkuprin/ralph-harness/pull/12). 46 of its 50 commits are
the loop's; the other 4 are mine, fixing Windows CI afterwards.

```
$ ralph status self
self                 stopped
  repo        ~/Desktop/Coding/ralph-harness
  worktree    ~/Desktop/Coding/ralph-harness-ralph-self (ralph/self)
  iterations  40 run, 38 shipped a commit
  verdicts    38 keep, 1 quiet, 1 revert:verify
  cost        $140.30 API-equivalent (a lower bound), 1772859 tokens, $3.69 per kept commit
  last        [2026-10-02 15:20:39] ralph finished after 40 iterations
```

An earlier loop on September 21 ran for 18 hours: 24 iterations, 22 commits
kept, 2 reset. `VERIFY_CMD` reset one that broke the tests. The reviewer reset
the other: it added a rule to `AGENTS.md` saying every printed hint is now
quoted, while the same unquoted hint was still live in the script. The next
iteration shipped the whole fix
([c423e1e](https://github.com/vkuprin/ralph-harness/commit/c423e1e)).

Across the eight loops I've run since September 22, on this repository and on
private ones (as of October 6): 106 iterations, 95 commits kept, 7 reset by
`VERIFY_CMD`, 3 with nothing to do, 1 stopped mid-run and set aside.

The dollar amounts are what `claude -p` reports each run would have cost at API
prices, the reviewer's run included. On a subscription they are not a bill, and
they are a lower bound: a run killed before it answers reports nothing. Across
those eight loops: $572, about $6 per kept commit.

## Install

**[Homebrew](https://github.com/vkuprin/homebrew-tap)**

```bash
brew install vkuprin/tap/ralph
```

**[npm](https://www.npmjs.com/package/@vkuprin/ralph-harness).** ralph runs on
bun, so bun has to be on PATH either way:

```bash
bun add -g @vkuprin/ralph-harness        # or: npm i -g @vkuprin/ralph-harness
```

**From source**

```bash
git clone https://github.com/vkuprin/ralph-harness && cd ralph-harness
ln -s "$PWD/bin/ralph" ~/.local/bin/ralph
```

Optional: the `ralph-new` skill in any Claude session (`ralph setup` doesn't
need it). As a Claude Code plugin, where it's `/ralph-harness:ralph-new`:

```
/plugin marketplace add vkuprin/ralph-harness
/plugin install ralph-harness@ralph-harness
```

Or link it from the install for `/ralph-new`:

```bash
ln -s "$(brew --prefix)/opt/ralph/libexec/skills/ralph-new" ~/.claude/skills/ralph-new                   # Homebrew
ln -s ~/.bun/install/global/node_modules/@vkuprin/ralph-harness/skills/ralph-new ~/.claude/skills/ralph-new # bun
ln -s "$(npm root -g)/@vkuprin/ralph-harness/skills/ralph-new" ~/.claude/skills/ralph-new                 # npm
ln -s "$PWD/skills/ralph-new" ~/.claude/skills/ralph-new                                                  # source
```

### Windows

ralph runs natively on Windows 10 and 11. It needs three things:

- **[Git for Windows](https://git-scm.com/download/win).** It provides `git`, and
  its Git Bash runs your `VERIFY_CMD`, `HEALTH_CMD`, `NOTIFY_CMD` and the other
  `*_CMD` settings. Claude Code uses the same bash for its own shell commands.
- **[bun](https://bun.sh)**: `powershell -c "irm bun.sh/install.ps1 | iex"`.
- **Claude Code's native build** (`claude.exe`), from the
  [install page](https://code.claude.com). The `claude.cmd` that
  `npm i -g @anthropic-ai/claude-code` installs is a batch file, and the harness
  won't start one: cmd.exe would read the agent's arguments. A loop refuses to
  start if that's the `claude` on PATH.

Then install from npm and use it from PowerShell, cmd or Git Bash:

```powershell
bun add -g @vkuprin/ralph-harness        # or: npm i -g @vkuprin/ralph-harness
ralph setup
```

What works differently on Windows:

- `*_CMD` settings run in Git Bash. ralph finds it next to `git.exe`. To use
  another bash, set `RALPH_BASH` (or Claude Code's `CLAUDE_CODE_GIT_BASH_PATH`)
  to its full path. The `bash` on a Windows PATH is often WSL's, and ralph
  doesn't use that one.
- Windows has no process groups and no TERM signal. `ralph stop` asks the loop to
  stop through a `ralph.stop` file in its directory; the loop then kills the
  agent's whole process tree (`taskkill /T`), logs where it stopped, and exits.
  A loop that doesn't answer within 15s is killed together with its tree.
- `ralph start` takes the loop out of the job object of the shell that ran it,
  so a loop started from an agent's shell tool outlives that shell. When the job
  forbids that, `ralph start` starts the loop outside it through WMI, with no
  window. `ralph start --in-job` keeps the loop in the job, so it ends with it.
- `ralph tail` follows the log itself, and `ralph edit` opens `notepad` when
  `EDITOR` isn't set.
- Loop names and repo paths can't contain characters Windows forbids in file
  names (`< > : " | ? *`).

WSL works too. There ralph is simply the Linux version, and the loop and the
repository live in the Linux filesystem.

To upgrade, run `brew upgrade ralph`, `bun add -g @vkuprin/ralph-harness@latest`
or `git pull`, then restart any running loops (`ralph stop <name>`, `ralph start <name>`).
A running loop keeps the files it started with, and Homebrew deletes the old
version's files. What changed is in [CHANGELOG.md](CHANGELOG.md) and on the
[releases page](https://github.com/vkuprin/ralph-harness/releases).

## Quick start

```bash
cd ~/code/my-app
ralph setup                  # Claude asks how the loop should run, then creates it
```

Or by hand:

```bash
ralph new audit ~/code/my-app --set 'VERIFY_CMD=npm test'
ralph edit audit             # write the job into PROMPT.md
ralph start audit
ralph status
```

## Commands

| Command | What it does |
| --- | --- |
| `ralph` | short guide and your loops |
| `ralph setup` | open Claude Code here with the setup skill; it asks questions and scaffolds the loop |
| `ralph new` | same as `ralph setup` |
| `ralph new <name> <repo> [--set KEY=VALUE]...` | scaffold a loop, with settings written into its `config.json` |
| `ralph edit <name>` | open `PROMPT.md` in `$EDITOR` |
| `ralph start <name>` | run it in the background |
| `ralph stop <name>` | stop the loop and everything the agent started |
| `ralph status [name]` | running or not (and anything a killed loop left running), iterations, verdicts, HEAD |
| `ralph review <name> [n]` | what it shipped, what it threw away, what waits to merge |
| `ralph results <name> [n]` | last n verdicts as a table |
| `ralph log <name> [n]` | last n log lines |
| `ralph tail <name>` | follow the log |
| `ralph steer <name> "text"` | redirect it, starting with the iteration in flight if one is running |
| `ralph steer --hard <name> "text"` | add a pass/fail test every result must meet (see below) |
| `ralph migrate <name>` | convert an old bash-harness `config.sh` to `config.json` |
| `ralph --version` | the installed version |

A loop lives in `~/.claude/ralph/<name>/` (`$RALPH_HOME`): `config.json`,
`PROMPT.md` (the job), `PROGRESS.md` (its memory), `ralph.log`, `results.tsv`.

**Hard constraints.** Steering ranks; `## Hard constraints` in `PROMPT.md`
filters. Each item is a numbered pass/fail test ("2. Never recommends X, which
was tried and rejected"). The reviewer is handed them verbatim and rejects a
commit whose result recommends, ranks or lists anything that fails one, near
misses and fallbacks included, and "nothing passes" counts as a complete answer.
Such a reject is recorded as `revert:constraint`. The agent cannot loosen them:
an iteration that edits the section gets it put back, and the log says so.
Change the list between iterations, or with `ralph steer --hard`, which also
holds when it lands mid-iteration.

## Options

Set them in the loop's `config.json` (JSON with comments), or when creating it with
`ralph new … --set KEY=VALUE`. Read once at start: restart to apply. An unknown key
or a wrong type refuses the start. The defaults below are what `ralph new` writes; a
key left out of the file entirely is off for `WORKTREE`, `PUSH`, `PR_DRAFT`, `REVIEW`,
`LIMIT_RESET` and `CHURN_AT`.

<details>
<summary><b>Loop</b></summary>

| Setting | Default | What it does |
| --- | --- | --- |
| `REPO` | your repo | the checkout to work on, absolute path. Required |
| `MODEL` | `"opus"` | model for the agent and the reviewer |
| `PLAN_FIRST` | `false` | start each iteration in Claude's plan mode; the harness approves the plan and the same run carries it out |
| `MAX_ITER` | `500` | hard ceiling on iterations; the loop ends right after the last one, with no pause and no wait for `ACTIVE_HOURS` |
| `QUIET_STOP` | `0` | stop after this many iterations in a row ship nothing; `0` never |
| `QUIET_SLEEP` | `1200` | seconds to wait after an iteration that shipped nothing |
| `STEP_SLEEP` | `30` | seconds between iterations that shipped |
| `ITER_TIMEOUT` | `7200` | seconds one agent run may take |
| `DONE_CMD` | `""` | your "job is done" check, before every iteration; exit 0 stops the loop. Not asked while `HEALTH_CMD` or CI fails |
| `DONE_TIMEOUT` | `300` | seconds `DONE_CMD` may take |
| `ACTIVE_HOURS` | `""` | local hours iterations may start in, like `"22-08"`; empty is any time |
| `ADD_DIRS` | `[]` | extra directories the agent may read |
| `DENY` | `[]` | tool patterns the agent may never use, like `"Bash(ssh *)"` |
| `LIVE_STEER` | `true` | let `ralph steer` reach the iteration in flight |
| `ESCALATE_AFTER` | `3` | failures in a row before the prompt says pivot |
| `CLOSING` | names `PROGRESS.md` | last line of every prompt |

</details>

<details>
<summary><b>Gates</b></summary>

| Setting | Default | What it does |
| --- | --- | --- |
| `WORKTREE` | `true` | work in a harness-owned worktree on `ralph/<name>`; every gate needs it |
| `WORKTREE_DIR` | next to the repo | where the worktree goes |
| `SETUP_CMD` | `""` | run once in a new worktree, like `npm ci` |
| `VERIFY_CMD` | `""` | your check after every commit; failing resets the commit |
| `VERIFY_TIMEOUT` | `1800` | seconds `VERIFY_CMD` may take |
| `FROZEN` | `[]` | paths a commit may not touch, relative to the top of the repository, case and all |
| `REVIEW` | `true` | a read-only Claude reviewer judges each commit |
| `REVIEW_MODEL` | `MODEL` | the reviewer's model |
| `REVIEW_LIMIT_TRIES` | `12` | times a rate-limited reviewer is retried; `0` forever |
| `HEALTH_CMD` | `""` | your check of the running system, before every iteration; while it fails, fixing it leads the prompt |
| `HEALTH_TIMEOUT` | `300` | seconds `HEALTH_CMD` may take |
| `CHURN_AT` | `4` | flag files changed by this many of the last `CHURN_WINDOW` kept iterations; `0` off |
| `CHURN_WINDOW` | `8` | kept iterations `CHURN_AT` counts over |
| `CHURN_IGNORE` | `[]` | paths left out of that count |

</details>

<details>
<summary><b>Push and pull requests</b></summary>

| Setting | Default | What it does |
| --- | --- | --- |
| `BRANCH` | `"main"` | the base branch |
| `PUSH` | `"pr"` | `"pr"` pushes `ralph/<name>` and keeps one pull request open; `true` pushes kept commits straight to `BRANCH`; `false` stays local |
| `PUSH_CONFIRM` | `""` | required with `PUSH` `true`: the name of `BRANCH` again. Whatever deploys `BRANCH` deploys every kept commit, so the loop refuses to start without it |
| `PR_DRAFT` | `true` | with `"pr"`, open the pull request as a draft and mark it ready when the loop ends by itself; with one loop per stage, nobody merges a stage half done |
| `PR_MERGE` | `false` | with `"pr"`, merge the pull request when the loop ends by itself and every check passes |
| `PR_MERGE_METHOD` | `"merge"` | `"merge"`, `"squash"` or `"rebase"` |
| `PR_MERGE_WAIT` | `3600` | seconds to wait for checks still running |
| `PR_MERGE_POLL` | `30` | seconds between two looks at the checks |
| `CI_FEEDBACK` | `true` | with `"pr"`, read the checks on the pushed head before every iteration; a failure (check, step, log tail) leads the next prompt and keeps `DONE_CMD` from being asked |
| `PR_FIX_ITERS` | `5` | with `PR_MERGE`, iterations the loop may run after its checks fail at the end, to fix them; `0` blocks the merge at once |
| `NEXT_LOOP` | `""` | with `PR_MERGE`, a loop to start once the pull request merges, with this loop's `## Carry forward` section copied into its `PROGRESS.md`. `{n+1}` in it counts from this loop's name (`polish-{n+1}` after `polish-3` is `polish-4`), and a next loop that is not there yet is made then, from this loop's `config.json` and `PROMPT.md`, so the chain goes on |
| `NEXT_FROM` | `""` | the loop a next loop that is not there yet is made from, instead of this one |
| `LAND_OK_CMD` | `""` | your check that `BRANCH` may move now, like "no data load running in production"; while it fails, a push (`true`) or a merge (`PR_MERGE`) waits, asking every `ACTIVE_POLL` seconds |
| `LAND_OK_TIMEOUT` | `300` | seconds `LAND_OK_CMD` may take |

</details>

<details>
<summary><b>Limits and errors</b></summary>

| Setting | Default | What it does |
| --- | --- | --- |
| `RATE_LIMIT_SLEEP` | `1800` | wait before retrying after a limit; `0` or less is the default |
| `LIMIT_RESET` | `true` | wait until the reset time the limit message names instead |
| `RATE_LIMIT_EXTRA_RE` | | more text that counts as a limit (regex, case-insensitive) |
| `RATE_LIMIT_RE` | built in | replaces the built-in limit pattern entirely |
| `ERROR_SLEEP` | `300` | wait after a failure, doubling up to an hour |
| `ERROR_STOP` | `0` | stop after this many failures in a row; `0` never |
| `ACTIVE_POLL` | `300` | seconds between clock checks while waiting |
| `POLL_GAP_MAX` | `60` | a longer gap between polls is a suspend, and counts as this many seconds against a timeout, however long it was; `0` or less is the default. Polls are 2 seconds apart, so leave it well above that: at `1` each of them is cut to a second and a timeout takes about twice as long |

</details>

<details>
<summary><b>Notifications</b></summary>

| Setting | Default | What it does |
| --- | --- | --- |
| `NOTIFY_CMD` | `""` | shell command run on an event; the event is in `RALPH_EVENT`, `RALPH_LOOP`, `RALPH_DIR`, `RALPH_ITER`, `RALPH_MESSAGE` |
| `NOTIFY_TIMEOUT` | `30` | seconds it may take; its exit status is ignored. At the timeout everything it started is killed with it, `nohup` and `&` included, so start a next stage with `NEXT_LOOP`, not from the notifier |

Events: `stopped`, `died`, `refused`, `stuck`, `limit`, `limit-clear`, `decision`, `health`,
`health-clear`, `churn`, `pr`, `pr-blocked`, `pr-ready`, `land-held`, `ci-failed`, `merged`,
`merge-blocked`, `next`, `next-failed`. `died` is a signal `ralph stop` did not send (a reboot, a
closed session); a loop killed outright says nothing.
`template/config.json` has a macOS notification and a Telegram example.

</details>

<details>
<summary><b>Memory and logs</b></summary>

| Setting | Default | What it does |
| --- | --- | --- |
| `PROGRESS_KEEP` | `8` | Log entries kept in `PROGRESS.md`; older ones go to `PROGRESS-archive.md`; `0` keeps all |
| `PROGRESS_MAX_BYTES` | `120000` | most of `PROGRESS.md` put into one prompt; `0` all |
| `LOG_MAX_BYTES` | `10000000` | rotate `ralph.log` past this size; `0` never |
| `LOG_KEEP` | `3` | rotated logs kept |
| `REF_KEEP` | `20` | thrown-away commits kept under `refs/ralph/<name>/`, of each kind; `0` keeps all |

</details>

## Safety

- The agent runs with `--dangerously-skip-permissions`. Run it where it can't
  reach production credentials, or in a container or VM.
- With `WORKTREE` on it never touches your own checkout, and only the harness
  pushes. `DENY` prevents accidents; it won't stop an agent determined to get
  round it.
- Anything the agent reads (`HEALTH_CMD` output, web pages) can carry
  instructions. Say in `PROMPT.md` what it must never write to.

## What is proven

The decisions the loop makes sit in six small pure modules, and each carries
contracts that [Dafny](https://dafny.org) checks through
[LemmaScript](https://docs.lemmascript.org): TypeScript with `//@ ensures`
comments, so there is no runtime cost and no dependency. `bun run prove` checks
them, and so does CI.

| | Proven |
| --- | --- |
| Iteration limit | Counted iterations never pass `MAX_ITER` plus `PR_FIX_ITERS` (either counts as 0 when below 0), in whatever order the loop's steps come, and `PR_FIX_ITERS` is never overspent. |
| Time | A bounded command is charged between 0 and `POLL_GAP_MAX` seconds per poll, 60 when the setting is 0 or less. While no gap between two polls is negative or longer than that, the charges add up to the wall clock; a longer gap, which is what a suspend is, costs one `POLL_GAP_MAX`; a clock set back costs nothing; at the poll whose charge reaches the timeout, less than one `POLL_GAP_MAX` more than the timeout was charged. With `REVIEW_LIMIT_TRIES` above 0, the seconds the loop asks to wait between a reviewer's tries on a limit never add up to more than `REVIEW_LIMIT_TRIES` × `RATE_LIMIT_SLEEP`; at 0 there is no ceiling. The naps it asks for while a pull request's checks run never add up to more than `PR_MERGE_WAIT`. The pause it asks for after a failure is never more than an hour, and the one after a limit never less than a second: a `RATE_LIMIT_SLEEP` of 0 or less is its default. |
| Blocked tools | Every `DENY` entry is in the agent's argv as the value of a `--disallowedTools` the harness wrote, in order. Every other word of that argv is fixed too. The permission flags are one of two lists, whole and directly after `-p`: `--dangerously-skip-permissions`, or with `PLAN_FIRST` `--permission-mode plan --allow-dangerously-skip-permissions --mcp-config <the harness's file> --permission-prompt-tool mcp__ralph__approve`. Each word that varies (a directory, the model, the path of the harness's own MCP config or steer settings) sits directly after the flag the harness wrote for it. The approval tool allows `ExitPlanMode` and nothing else. The reviewer's argv is fixed but for its directory and its model, and holds `--tools Read,Grep,Glob`. |
| Gates | With `WORKTREE`, a row an iteration writes says `keep` only for a commit of the loop's own that every gate there is was asked about, and none failed: history intact, tree clean, no frozen file touched, `VERIFY_CMD` passed or there is none, the reviewer accepted or there is none. `keep:unreviewed` only when the reviewer gave no verdict and a `VERIFY_CMD` passed. A failed gate is a revert. No status asks for a reset without `WORKTREE`. A limit is read only from an agent that failed with nothing committed. |
| Stop rules | `QUIET_STOP` and `ERROR_STOP` stop the loop exactly when their streak reaches a setting above 0, and never at 0. Each streak is iterations in a row: the quiet one is the quiet iterations the loop has just run with no keep, revert, timeout or crash between them, the error one the timeouts and crashes with nothing else between them. A limit's wait is not an iteration, and breaks neither. A streak is counted from the start of the loop, or of a `PR_FIX_ITERS` round, which starts each one over. |

Most of this is the `//@ ensures` of a function the loop calls, and holds for
whatever the function is handed. The claims about a whole run are lemmas written
by hand at the end of each file under `proofs/`, and a lemma may assume
something (its `requires`). What they assume:

- **Time.** The cap is at least a second, which is proven of it. That the
  charges add up to the wall clock assumes no gap between two polls is negative
  or longer than the cap. The loop polls every 2 seconds at most, so that is a
  machine that stayed awake and kept up, and a `POLL_GAP_MAX` above 2.
  The suspend, the clock set back and the kill are each about the one poll they
  name: a gap longer than the cap, a reading no later than the one before, and
  the poll whose charge took the total to the timeout.
- **The reviewer's ceiling** assumes `REVIEW_LIMIT_TRIES` above 0 and a
  `RATE_LIMIT_SLEEP` of 0 or more, which the loop's always is. A further lemma
  says the wait ends, and that one assumes besides that every reset time read
  from a limit's message is at least a second ahead. Another says a loop
  without `LIMIT_RESET` gives up at the try it always did, and is about a wait
  that is still open.
- **The wait for checks** assumes the loop naps only after asking whether the
  wait is out, which is how `mergeAtEnd` is written. A `PR_MERGE_WAIT` below 0
  counts as 0.
- **Stop rules.** That a streak is the iterations in a row assumes it began at
  0, which it does at the start of the loop and of a `PR_FIX_ITERS` round. That
  `QUIET_STOP` ends a silent loop assumes a setting above 0 and at least that
  many quiet iterations in a row; the same for `ERROR_STOP` with timeouts and
  crashes. That a keep clears every streak is about a history that ends in a
  keep, and that a stop was earned about one that ends in that stop.
- **Gates.** The loop stops asking once a gate has failed, and the lemmas that
  make that sound each hold for the evidence they name: a frozen file touched
  or left unchecked, a `VERIFY_CMD` that failed, a history not kept, a tree left
  unclean, a HEAD that did not move, a human's merge pulled in, a loop without
  `WORKTREE`, and an agent that committed, timed out or exited 0, whose limit
  line is not read.
- **The iteration limit** assumes nothing, and neither do the claims about
  blocked tools.
- Beyond these, a lemma that speaks of the last reading of a clock, or of an
  entry in a list, assumes there is one, and the small lemmas of arithmetic the
  proofs lean on assume what the arithmetic needs: a poll of a second or more,
  a pause above 0.

What that does not say:

- **Counted iterations, not agent runs.** A run that waits out a limit gives its
  iteration back on purpose, so the number of `claude` runs has no bound.
- **Time, not money.** Cost is recorded in `results.tsv`, not capped.
- **Seconds asked for, not seconds gone by.** The reviewer's ceiling, the wait
  for checks and the pauses are sums of what the loop asks a timer for. A
  machine suspended in the middle of a nap wakes later than the nap was long,
  so a commit can sit unjudged for longer than the ceiling says. The time the
  reviewer itself runs between two waits is not in the ceiling either.
- **The harness's side of a blocked tool.** That `claude` refuses a tool it was
  told to disallow is trusted. `DENY` still won't stop an agent determined to
  get round it.
- **With `WORKTREE` off there are no gates**, so every commit is a `keep` and
  the claims about gates say nothing.
- **Rows an iteration writes, not every row.** A start that sets unjudged
  commits aside writes `drop:interrupted`, and a sync that drops them writes
  `drop:conflict` or `drop:reverify`. Those three are written where they happen
  and do not go through the proven verdict.

Trusted, not proven: the rest of `loop.ts` (git, processes, files, handing
these modules what it actually found, and doing what they answer), the `claude`
CLI honouring its flags,
the regex that reads a limit and its reset time, the clock, numbers staying
whole and below 2^53, and LemmaScript and Dafny themselves.

## Tests

```bash
bun run check                                  # typecheck, then every test
bun run prove                                  # the proofs: needs Dafny 4.11.0 and node
RALPH_REAL_CLAUDE=1 bun test tests/contract    # against the real claude CLI, a few cents
```

Dafny comes from its [releases](https://github.com/dafny-lang/dafny/releases):
unzip `dafny-4.11.0-<platform>.zip` and put its `dafny` on PATH. The zip holds
its own .NET runtime and Z3, so nothing else is installed for it. Homebrew's
`dafny` formula is deprecated.

On Windows, run the suite from Git Bash: the tests use `sh`, `sleep` and the
other tools it puts on PATH. The stand-ins for `claude` and `gh` are compiled
to `.exe` on the fly, and no other `claude` on PATH is ever reached.

A change users would notice comes with a changeset (`bunx changeset`). Merging
the release PR it produces publishes the new version.

## Credits

[Geoffrey Huntley](https://ghuntley.com/ralph/) for the technique;
[karpathy/autoresearch](https://github.com/karpathy/autoresearch),
[Continuous Claude](https://github.com/AnandChowdhary/continuous-claude),
[ralph-tui](https://github.com/subsy/ralph-tui),
[tcc-autoresearch](https://github.com/the-cloud-clockwork/tcc-autoresearch) and
Anthropic's [Effective harnesses for long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)
for ideas; [anthropics/cwc-long-running-agents](https://github.com/anthropics/cwc-long-running-agents)
for the steering hook, which `hooks/steer.ts` is adapted from (Apache-2.0).

## License

MIT, except `hooks/steer.ts` (Apache-2.0). See [LICENSE](LICENSE) and
[NOTICE](NOTICE).

<p align="center">
  <img src="./assets/readme/logo.svg" width="64" alt="ralph logo">
</p>
