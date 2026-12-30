---
"@vkuprin/ralph-harness": patch
---

`RATE_LIMIT_SLEEP` of 0 or less is the default, 1800 seconds, and the log says so at the start, as it does for `ITER_TIMEOUT` and `VERIFY_TIMEOUT`. An iteration that hits a limit is given back and tried again, so with a pause of 0 the loop started `claude` back to back for as long as the limit lasted, and `MAX_ITER` never ended it. The reviewer's retries on a limit read the same setting and now pause too.
