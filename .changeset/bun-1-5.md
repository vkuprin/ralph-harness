---
"@vkuprin/ralph-harness": major
---

The supported Bun is now 1.5.0 or later (`engines.bun`, up from 1.3.8). The suite runs on Bun 1.5.0 on every platform and no longer on 1.3.8, so an older Bun is untested from this release on: upgrade with `bun upgrade` before installing. Nothing else about a loop changes, and the harness still has no runtime dependencies; the development tooling (TypeScript 7.1, ESLint, typescript-eslint, Prettier, Changesets) moved to its latest versions alongside.
