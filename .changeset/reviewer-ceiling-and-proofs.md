---
"@vkuprin/ralph-harness": patch
---

With `LIMIT_RESET` and `REVIEW_LIMIT_TRIES` above 0, the reviewer's wait on a limit stays under its ceiling of `REVIEW_LIMIT_TRIES` × `RATE_LIMIT_SLEEP` seconds whichever way each limit is waited out. (`REVIEW_LIMIT_TRIES: 0` has no ceiling and still waits for ever.) A wait for a reset time was counted against the ceiling, but the naps after it only against the tries, so a long reset wait followed by limit messages that named no time held a commit no gate had judged for nearly twice the ceiling: with the defaults, a 21,000s reset wait and ten 1,800s naps came to 39,000s against 21,600s. The reviewer now gives up when one more nap would pass the ceiling, and the reason in `results.tsv` says so. For a loop without `LIMIT_RESET` this changes nothing.

The decisions the loop makes are machine-checked. Six pure modules (the agent's argv and the plan approval, the timeout arithmetic, iteration counting, the stop rules and backoff, the bounded waits, and the keep or revert verdict) carry contracts that Dafny proves through LemmaScript, with `bun run prove` and a `proofs` job in CI. The contracts are comments, so the runtime still has no dependencies, and nothing else about how a loop runs changes. The README's "What is proven" says what the proofs cover and what they trust.
