---
"@vkuprin/ralph-harness": patch
---

`QUIET_STOP` counts quiet iterations in a row, as its description always said. The count used to start over only at a kept iteration, so a revert or a crash between two quiet iterations left it standing: with `QUIET_STOP: 2`, a quiet iteration, a reverted one and another quiet one stopped the loop, on an agent that had just tried something. A revert, a timeout or a crash now starts the count over, as a keep does. A limit's wait still does not, because it is not an iteration. A loop that reverts or fails between its quiet iterations therefore runs longer than it did before it stops on `QUIET_STOP`; `ERROR_STOP` and `MAX_ITER` are unchanged.
