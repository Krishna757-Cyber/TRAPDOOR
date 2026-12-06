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
- **Weekly Difficulty Calendar**:
  - **Mon**: Tier 1 Coincidence
  - **Tue**: Tier 2 Overfit
  - **Wed**: Tier 3 Underfit
  - **Thu**: Tier 4 Exclusion (`NOT`)
  - **Fri**: Tier 3 / 4 Underfit
  - **Sat**: Tier 5 Boss
  - **Sun**: Tier 5 Double Decoy
- **30-Puzzle Validated Bank (`bank/bank.json`)**: generated offline (`npm run bank`) with greedy-solver boundedness checks, confirm-only failure guarantees for underfit traps, and auto-generated editorials.
- **Lazy-loaded 3D Lattice & Collective Atlas**: pure `three` instanced `4 × 4 × 3` grid (`134.9 KB` gzip lazy chunk) with BFS light-flood reveal, community heat glow, breakthrough beacons, frame-time auto-fallback to `LatticeMini2D`, reduced-motion mode, and a screen-reader `<table class="sr-only">` (`LatticeTable`).
- **Accessibility & Craft**: color-blind-safe light/dark + `✓`/`✗` verdicts (never red-vs-green verdict indicators), keyboard-navigable chip rule builder, synthesized Web Audio cues (`Mute` toggle), high-contrast WCAG pairs (`npm run budgets`), and zero external runtime network requests (`permissions.http.enable: false`).

---

## Reddit Integration & Privacy

- **Zero accounts outside Reddit**: identity comes directly from `@devvit/web/server` (`context.userId`, `context.username`, Snoovatar lookup). Logged-out Reddit visitors can play the warm-up puzzle `#000` with no saved history.
- **What is stored in Redis**: Reddit `userId`, username/Snoovatar opt-in preference (`hideMe`), per-puzzle attempt state, scores, daily streak, earned badges, and UI settings (sound, reduced motion, tutorial seen). Never email, phone, real name, IP address, or location.
- **Explicit sharing only**: sharing a redacted deduction trace comments on the daily post only when the player taps the Share button.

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
