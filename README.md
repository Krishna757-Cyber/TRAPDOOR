# TRAPDOOR: The Daily Descent

**Be wrong on purpose.** A daily deduction game built for Reddit with Devvit Web (`React 19` + `TypeScript` + `Vite 8` + `Hono` + `Redis`).

---

## How to Play in 10 Seconds

1. **Read the three starter cards** the Verdict Machine already accepted.
2. **Lock your first instinct** (before touching any probe tokens).
3. **Spend up to 8 experiments**: pick a card in the `4 × 4 × 3` universe, **predict** whether the machine will **Accept** or **Reject**, then test it. Breaking your own first guess earns a `+15` breakthrough bonus.
4. **Build and submit the secret rule** (up to 3 attempts) — then watch the `4 × 4 × 3` Lattice ignite across every accepted card and compare your reasoning against the community in the **Collective Atlas**.

---

## Why TRAPDOOR Exists

Most deduction games reward finding cards that confirm your hunch. TRAPDOOR targets **confirmation bias**:

- **Overfit trap**: your first instinct is *broader* than the secret rule, so probing inside your rule soon turns up a rejection.
- **Underfit trap**: your first instinct is *narrower* than the secret rule — every card inside your instinct gets accepted, so only testing *outside* your instinct can save you.
- **Double decoy (Sunday boss)**: two plausible decoys mask a three-atom boolean rule.

---

## Features

- **Server-authoritative secrecy**: the secret `rule`, `decoys`, `editorial`, and 48-bit truth table stay on the server until an attempt finishes (`solved` or `jammed`).
- **48-card universe (`4 × 4 × 3`)**: `circle`, `triangle`, `square`, `star` × `red`, `blue`, `yellow`, `green` × quantities `1, 2, 3`.
- **Guided Warm-Up (#000)**: unranked onboarding puzzle (also available to logged-out visitors and replayable anytime).
- **Weekly Difficulty Calendar** (canonical `WEEKLY_CALENDAR` in `src/shared/types.ts`):
  - **Mon**: Tier 1 Coincidence
  - **Tue**: Tier 2 Overfit Trap
  - **Wed**: Tier 3 Underfit Trap
  - **Thu**: Tier 4 Exclusion Overfit (`NOT`)
  - **Fri**: Tier 3 Deep Underfit
  - **Sat**: Tier 5 Underfit Boss
  - **Sun**: Tier 5 Double Decoy
- **30-Puzzle Validated Bank (`bank/bank.json`)**: generated offline (`npm run bank`) with greedy-solver boundedness checks, confirm-only failure guarantees for underfit traps, and auto-generated editorials.
- **Live 2D / 3D Lattice & Collective Atlas**: pure `three` instanced `4 × 4 × 3` grid (lazy-loaded `<= 200 KB` gzip chunk) with BFS light-flood reveal, mid-game `2D Matrix / 3D Cube` map toggle, community heat glow, breakthrough beacons, frame-time auto-fallback to `LatticeMini2D`, reduced-motion mode, and a screen-reader `<table class="sr-only">` (`LatticeTable`).
- **Accessibility & Craft**: color-blind-safe light/dark + Emerald ACCEPT (`✓`) & Muted Crimson REJECT (`✗`) indicators (never colour-only), visible shape labels + geometric SVGs, keyboard-navigable chip rule builder with Undo/Reset, synthesized Web Audio cues (`Mute` toggle), high-contrast WCAG pairs (`npm run budgets`), and zero external runtime network requests (`permissions.http.enable: false`).

---

## Reddit Integration & Privacy

- **Zero accounts outside Reddit**: identity comes directly from `@devvit/web/server` (`context.userId`, `context.username`, Snoovatar lookup). Logged-out Reddit visitors can play the warm-up puzzle `#000` with no saved history.
- **What is stored in Redis**: Reddit `userId`, username/Snoovatar opt-in preference (`hideMe`), per-puzzle attempt state, scores, daily streak, earned badges, and UI settings (sound, reduced motion, tutorial seen). Never email, phone, real name, IP address, or location.
- **Explicit User Actions sharing only**: sharing a spoiler-free deduction trace displays the exact comment text, states the user's Reddit username attribution, and posts via `runAs: 'USER'` as a reply to the thread sticky comment only after a two-step user confirmation. (While an app is unpublished for hackathon playtesting, Reddit restricts `runAs: 'USER'` User Actions per platform rules unless approved/permitted.)

---

## Development & Verification

### Prerequisites

- Node.js `>= 24.0.0` (see `package.json`)
- Devvit CLI (`npm run login` -> `devvit login`) for Reddit playtesting

### Key Commands

```bash
# Install dependencies
npm install

# Run full verification gate (typecheck + eslint + vitest + vite build + budgets)
npm run check

# Run local interactive simulator (http://localhost:3000) with user switcher & crowd seeder
npm run local

# Regenerate & validate the 30-puzzle bank (bank/bank.json)
npm run bank

# Run contrast & gzip bundle budget checks only
npm run budgets
```

### Reddit Playtest (Unpublished)

```bash
npm run login
npm run deploy   # runs typecheck, lint, and devvit upload (do NOT run devvit publish)
```

---

## Fonts & Audio Attribution

- **Fraunces** (display serif): bundled locally (`src/assets/fonts/fraunces-var.woff2`), SIL Open Font License 1.1 ([licenses/FRAUNCES-OFL.txt](licenses/FRAUNCES-OFL.txt)).
- **IBM Plex Sans** & **IBM Plex Mono**: bundled locally (`src/assets/fonts/plex-*.woff2`), SIL Open Font License 1.1 ([licenses/IBM-PLEX-OFL.txt](licenses/IBM-PLEX-OFL.txt)).
- **Audio & parchment texture**: procedurally synthesized via Web Audio API (`src/client/audio/sound.ts`) and deterministic local PNG generator (`scripts/gen-noise.ts` -> `src/assets/noise.png`).
