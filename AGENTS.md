# TRAPDOOR: The Daily Descent — Agent Context

## 0. Mission & Non-Negotiables
TRAPDOOR: The Daily Descent is a daily deduction game inside a Reddit post (Devvit Web) for Reddit's Game of the Day Hackathon. Tagline: **Be wrong on purpose.**

1. **Devvit Web only**: React 19 + TypeScript (strict) + Vite 8 client, Hono server (`@devvit/web/server`), Redis, Devvit Scheduler. Everything runs on Reddit.
2. **Zero external network access at runtime**: no CDN, remote fonts, analytics, OAuth, SMS, or email services. Every asset is bundled; `devvit.json` disables HTTP fetch.
3. **Reddit-native identity**: No accounts, sign-in forms, emails, or phone numbers. Server reads `userId` and username via `@devvit/web/server` (`context` / `reddit`). Store only Reddit `userId`, game state, scores, streak, and settings.
4. **Server is authoritative**: The secret rule, truth table, and editorial never reach the client before the player's attempt finishes (`solved` or `jammed`).
5. **Mobile first**: 390 x 844 portrait primary target (must work 360 px wide and up to 520 px centered on desktop). No page scroll during play.
6. **Hand-crafted brass-and-midnight aesthetic**: No UI kit, no Tailwind, no animation library, no icon pack, no purple gradients, no Snoo/karma/subreddit jokes inside the game.
7. **Unpublished playtesting**: Upload privately (`devvit upload`), test in a public test subreddit, never publish for review (`devvit publish`).
8. **Code quality**: Strict TypeScript (`no any`), ESLint + Prettier, zod-validated API boundaries, Vitest unit & integration coverage, pure `src/shared` core with zero platform imports.

## 1. Repository Layout
- `devvit.json`: Devvit Web manifest (`post.dir: "dist/client"`, `default` inline splash, `game` expanded entrypoint, `server`, `permissions`, `menu`, `scheduler`, `triggers`).
- `src/shared/`: Pure TypeScript core (no `@devvit/*` or DOM imports) — cards, atoms, rule AST, 48-bit masks, evaluator, text formatter, builder-to-AST, generator, validator, greedy solver, confirm-only simulator, scoring, API contracts.
- `src/server/`: Hono app wrapped by `createServer` from `@devvit/web/server`. `/api/*` client routes and `/internal/*` menu/scheduler/trigger routes.
- `src/client/`:
  - `splash.html` + `splash.ts`: Lightweight vanilla TypeScript inline landing page (no React, no WebGL, <= 12 KB gzip).
  - `index.html` + `main.tsx` + `App.tsx`: Expanded React app.
  - `styles/`, `components/`, `screens/`, `state/`, `lattice3d/` (lazy-loaded Three.js / R3F), `audio/`, `i18n/en.ts`.
- `bank/bank.json`: Curated & validated daily puzzles generated offline via `npm run bank`.
- `scripts/`: `gen-bank.ts`, `check-budgets.ts`, `gen-noise.ts`, `subset-fonts.sh`.
- `tests/`: `shared/`, `server/`, `client/`.

## 2. Technical Constraints & Budgets
- Inline splash first paint < 1 s (`<= 12 KB` gzip JS).
- Expanded core bundle `<= 250 KB` gzip (excluding fonts).
- Lazy 3D lattice chunk `<= 200 KB` gzip.
- Self-hosted subsetted woff2 fonts `<= 200 KB` total.
- Contrast: text `>= 4.5:1`, UI components `>= 3:1` (enforced by `scripts/check-budgets.ts`).
- Do not rely on `localStorage` for critical state; persist settings and progress in Redis per `userId`.
- All strings live in `src/client/i18n/en.ts`.

## 3. Working Method
- Build strictly in Phases 0 through 7. Do not advance past a phase until its gate passes.
- After every phase run `npm run check` (`test:types`, `lint`, `test`, `build`) and report in the format: `Done · Verified · Risks · Next`.
- Record architectural choices and `VERIFY` findings in `DECISIONS.md`.
