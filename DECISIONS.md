# TRAPDOOR: Decisions & Verification Log

## Architecture Decisions
- **App slug (`devvit.json#name`)**: Chosen `trapdoor-descent` (16 chars, lowercase alphanumeric + hyphens) instead of generic `trapdoor` to minimize namespace collision on `developers.reddit.com`. Update during `devvit upload` if already claimed.
- **Server framework**: `hono` (`@hono/node-server` + `@devvit/web/server` `createServer`), matching Reddit's `reddit/devvit-template-react` (`0.15.4`). Server app factory is split into `src/server/app.ts` (`createApp()`) and `src/server/index.ts` (`serve(...)`) so Vitest integration tests can call `app.request(...)` without binding a port.
- **Styling**: Pure CSS with custom properties (`src/client/index.css` and inline critical CSS in `src/client/splash.html`) and inline SVG. Removed `@tailwindcss/vite` and `tailwindcss` from the template per spec non-negotiable #6.
- **Lightweight splash**: `src/client/splash.ts` is vanilla TypeScript with zero React and zero runtime `zod` import (uses type-only imports + tiny type guards) so the inline splash total stays at ~5.6 KB gzip (`splash.html` + `default.js` + shared `client.js`).
- **Expanded entrypoint filename**: `index.html` (`src/client/main.tsx`) mapped to `"game"` with `height: "tall"`, and `splash.html` (`src/client/splash.ts`) mapped to `"default"` with `height: "regular"`.
- **Testing & validation**: Added `zod`, `vitest`, `@testing-library/react`, `jsdom`, and `tsx` on top of the template's strict TypeScript (`tools/tsconfig.*.json`) and ESLint setup (including `tools/tsconfig.tests.json` for type-aware linting of `tests/`).

## Phase 0 VERIFY Matrix
Confirmed against installed `@devvit/web@0.15.4` / `@devvit/shared-types` schemas vs pending real private upload (`devvit upload`) + phone test:

| # | Item | Local SDK / Schema Check (`0.15.4`) | Real Upload & Phone Check | Status |
|---|---|---|---|---|
| 1 | Current Devvit CLI command & React template | `npm create devvit@latest --template=react` (`reddit/devvit-template-react`); ships `@devvit/web@0.15.4`, `@devvit/start@0.15.4`, `hono`, `vite@8.3.7`, `react@19.3.1`, `ts@6.0.3` | Needs `devvit login` + `devvit upload` | SDK confirmed; upload pending |
| 2 | `requestExpandedMode` usage & exact `devvit.json` entrypoint schema | `requestExpandedMode(event, 'game')` is synchronous (`void` return in `.d.ts`). In `config-file.v1.json`, `post.entrypoints.default` has `entry`, `height` (`short`/`regular`/`tall`), and `inline` (marked deprecated in schema, kept for compatibility) | Pending real phone tap | SDK confirmed; phone pending |
| 3 | `context.userId` & current-username call | `context.userId` (`T2 \| undefined`) & `context.username` exist on `@devvit/web/server` `context`; `reddit.getCurrentUsername()` resolves `string \| undefined` | Pending real upload test | SDK confirmed; upload pending |
| 4 | Logged-out visitor presentation in interactive posts | `reddit.getCurrentUsername()` docs state it resolves `undefined` for logged-out custom post renders; `GET /api/init` returns `signedIn: false` cleanly | Pending logged-out post view | SDK confirmed; upload pending |
| 5 | `localStorage` and Clipboard API in Reddit WebView | Expanded spike includes live `localStorage` probe, `navigator.clipboard.writeText` probe, and selectable `<textarea>` fallback | Pending real iOS/Android test | Pending phone test |
| 6 | Snoovatar URL call & loading in WebView | `reddit.getSnoovatarUrl(username)` and `context.snoovatar` exist in `0.15.4`; spike renders `<img>` with `onLoad`/`onError` probe + brass initial glyph fallback | Pending real phone test | SDK confirmed; phone pending |
| 7 | User-action comment & `subscribeToCurrentSubreddit` while unpublished | `config-file.v1.json` notes `asUser` is deprecated in favor of `reddit.scope: "user"`, whereas `RedditClient.d.ts` still instructs adding `SUBSCRIBE_TO_SUBREDDIT` in `permissions.reddit.asUser`. Must test in Phase 4 / unpublished upload | Pending unpublished upload test | Docs conflict noted; upload pending |
| 8 | Posting & stickying the app's own comment | `reddit.submitComment` + `comment.distinguish(true)` exist on `@devvit/reddit` | Pending real upload test | SDK confirmed; upload pending |
| 9 | Scheduler cron / one-shot behaviour in a test subreddit | `scheduler.tasks['spike-once']` without `cron` + `scheduler.runJob({ name: 'spike-once', runAt })` validates in `config-file.v1.json`; handler writes `spike:scheduler:last` in Redis | Pending real upload test | SDK confirmed; upload pending |
| 10 | Inline viewport size on iPhone, Android, and desktop | Splash displays live `window.innerWidth × window.innerHeight` in `#meta-line`; styled for ~390x320 and ~600x320 | Pending real phone & desktop check | Pending phone test |
| 11 | Bundled fonts & images load with zero external requests | `permissions.http` set to `{ enable: false, domains: [] }`; zero external URLs in Phase 0 client assets | Pending real phone network check | Local confirmed; upload pending |

## Measured Phase 0 Bundle Sizes (`dist/client`)
- `splash.html`: 4,144 B raw (1,782 B gzip)
- `default.js` (`splash.ts`): 1,059 B raw (595 B gzip)
- `client.js` (shared `@devvit/web/client`): 8,944 B raw (3,239 B gzip)
- `index.html`: 492 B raw (297 B gzip)
- `game.js` (React 19 + zod + App): 311,631 B raw (93,579 B gzip)
- `game.css`: 791 B raw (461 B gzip)

## Phase 1–5 Architecture Decisions
- **Pure core engine (`src/shared/`)**: Zero platform/DOM imports. 48-card universe (`id = shape * 12 + colour * 3 + (quantity - 1)`) encoded in 48-bit `bigint` truth-table masks (`[lo32, hi16]`). Two rules are equivalent iff their masks match.
- **Starter diversity & T2/T4 trap math**:
  - On `4 x 4 x 3`, every Tier 2 target (`A AND B` across 8 cards) and single-attribute Tier 1 shape/colour target spans only 8–12 cards, forcing at least one starter pair with `minDiff = 1` (by pigeonhole across 2–3 attributes). Tier 1 and Tier 2 require `minDiff >= 1` (`sumDiff >= 5`), while Tiers 3–5 enforce `minDiff >= 2`.
  - Every Tier 4 rule (`NOT` over 1–2 atoms, `8..28` accepted cards, non-equivalent to T1–T3) naturally produces an `overfit` trap against a positive single-atom decoy; Tiers 3 and 5 provide `underfit` and `double` decoy traps aligned to the weekly calendar (`Mon T1`, `Tue T2`, `Wed T3`, `Thu T4`, `Fri T3/T4`, `Sat T5`, `Sun T5 double`).
- **Authoritative server & Redis sets (`src/server/`)**:
  - `@devvit/redis` exposes strings, hashes, sorted sets, and `watch`/`multi`/`exec` optimistic transactions, without Redis `SET` commands (`sAdd`/`sMembers`). Cohort/participant tracking uses Redis hashes (`hSet`/`hKeys`/`hGetAll`) both in production Redis and `InMemoryRedis`.
  - `pz:*` secret fields (`rule`, `decoys`, `editorial`, truth-table mask) stay strictly server-side until `attempt.status` reaches `solved` or `jammed`.
  - Bank data is imported statically via `bank/bank.json` so Vite bundles it into `dist/server/index.cjs` with zero runtime filesystem reads.
- **Pure Three.js lazy chunk instead of React Three Fiber (`src/client/lattice3d/`)**:
  - Named imports from `three` (`Scene`, `PerspectiveCamera`, `WebGLRenderer`, `BufferGeometry`, `SphereGeometry`, `MeshStandardMaterial`, `InstancedMesh`, etc.) inside dynamic `import('./LatticeCanvas')` tree-shake cleanly under the 200 KB gzip budget (`134.9 KB` gzip), whereas bundling `@react-three/fiber` exceeded the budget.
  - Progressive enhancement: auto-falls back to `LatticeMini2D` when WebGL fails, `reducedMotion` is enabled, or `FrameTimeGuard` measures `> 40 ms` average frame time over 2 seconds, alongside a hidden semantic `<table class="sr-only">` (`LatticeTable`) for screen readers.
- **Procedural Web Audio & self-hosted assets**:
  - Mechanical stamp/switch/bell sounds (`src/client/audio/sound.ts`) use pure Web Audio synthesis (zero external or static audio files).
  - Fonts (`fraunces-var.woff2`, `plex-sans-400/500/600.woff2`, `plex-mono-500.woff2`) and parchment noise (`src/assets/noise.png`) are bundled locally (`permissions.http.enable: false`).

## Measured Phase 5 Bundle & Contrast Audit (`npm run budgets`)
- **Inline splash (`splash.html` + `default.js`)**: `5.8 KB / 12.0 KB` gzip
- **Expanded core (`game.js` + `game.css` + `index.html` + `modulepreload-polyfill.js`)**: `115.3 KB / 250.0 KB` gzip
- **Lazy 3D chunk (`LatticeCanvas.js`)**: `134.9 KB / 200.0 KB` gzip
- **Self-hosted `.woff2` fonts (5 files)**: `119.7 KB / 200.0 KB` raw
- **WCAG contrast pairs**: 11 / 11 checked pairs pass (`>= 4.5:1` text, `>= 3.0:1` UI controls; `paper-50 on ink-950` `17.16:1`, `iron-500 on ink-800` `4.09:1`).

## Hackathon Audit & Remediation Decisions (Dec 2026)
- **Canonical Weekly Calendar (`src/shared/types.ts`)**: Resolved calendar discrepancy between `WEEKLY_CALENDAR`, `scripts/gen-bank.ts`, `ProfileSheet.tsx`, and `README.md` so all 4 reference a single canonical Mon–Sun schedule (`Mon T1 coincidence`, `Tue T2 overfit`, `Wed T3 underfit`, `Thu T4 overfit`, `Fri T3 underfit`, `Sat T5 underfit`, `Sun T5 double`), matching all 30 entries in `bank/bank.json`.
- **Devvit `0.15.4` User Actions & Permissions (`devvit.json`, `post.ts`, `game.ts`)**: Inspected `node_modules/@devvit/reddit/models/Comment.js` and `common.js`: despite `config-file.v1.json` marking `asUser` deprecated in favor of `scope: "user"`, `@devvit/reddit@0.15.4` still runs `assertUserScope(...)` throwing unless `permissions.reddit.asUser` lists `"SUBMIT_COMMENT"` and `"SUBSCRIBE_TO_SUBREDDIT"`. Configured both `"scope": "user"` and `"asUser"`, passed `runAs: 'USER'` in `shareTraceComment`, saved sticky comment IDs (`stickyCommentId`), targeted the sticky comment parent, and required a 2-step explicit confirmation with exact preview and `u/{username}` attribution.
- **Daily Post Lock Recovery (`src/server/core/post.ts` & `src/server/redis/memory.ts`)**: Replaced the non-expiring `postCreating` hash flag with an atomic 60s expiring key (`keys.postLock(dayKey)` with token check + `try/finally` release) and implemented real TTL expiration inside `InMemoryRedis`.
- **Devvit `0.15.4` Redis `NX` & `Post.id` SDK Compatibility (`src/server/core/game.ts`, `post.ts`, `menu.ts`, `forms.ts`)**: Inspected `@devvit/redis/RedisClient.js` and `RedisMock.js`: `redis.set(k, v, { nx: true })` returns `""` (empty string) rather than `undefined` on NX miss, so `shareTraceComment` and `createIdempotentDailyPost` now require `acquired !== 'OK'` cleanly across both live Redis and `InMemoryRedis`. Additionally, `buildRedditPostUrl` prefers `post.permalink` or strips any `t3_` prefix from Devvit `T3` post IDs so moderator menu/form redirects avoid `/comments/t3_...`.
- **Practice Active-Puzzle Isolation (`src/server/core/game.ts`, `PracticeSheet.tsx`)**: Refuses starting a practice session on today’s active daily puzzle (`403 NOT_FINISHED`) until the player’s official daily attempt finishes, eliminating early-reveal cheating while disabling the unfinished item cleanly in UI.
- **Collective Mind & Verdict Clarity**: Extended `CommunityReport` with `avgExperimentsToSolve` and `mostPopularExperiment`, kept sample-size safeguard (`>= 10` for full charts + honest `earlyTally` below 10), paired Emerald ACCEPT (`#34D399` + `✓` + glow) and Muted Crimson REJECT (`#E58A8A` / `#B85252` + `✗` + slash) with visible text shape tabs (`Circle`, `Triangle`, `Square`, `Star`), highlighted Counterexample breakthroughs (`COUNTEREXAMPLE · +15` + Evidence Log badge), localized reset timestamps, and added `Undo` + `Reset` to `ChipRule`.
