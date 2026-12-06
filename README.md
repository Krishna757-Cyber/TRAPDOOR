# TRAPDOOR: The Daily Descent

**Be wrong on purpose.** A daily deduction game built for Reddit with Devvit Web (`React 19` + `TypeScript` + `Vite 8` + `Hono` + `Redis`).

> [!WARNING]
> **Hackathon release rule:** Keep this app **private and unpublished** until the Reddit Game of the Day Hackathon finishes. Upload only with `npm run deploy` (`devvit upload`), and **never** run `devvit publish`.

---

## Try It (Demo Subreddit)

- **Demo Subreddit:** `[TBD during WP9 upload — link your public <200-member test subreddit here]`
- **Demo Judge Post:** `[TBD during WP9 upload — link the Wednesday Tier 3 demo post here]`

---

## Screenshots

| Inline Splash (`390×320`) | Investigation Stamp (`#017`) | 3D Lattice Reveal |
|---|---|---|
| ![TRAPDOOR inline splash showing 3 starter cards and tier rating](docs/splash.png) | ![TRAPDOOR Verdict Machine mid-stamp showing accepted counterexample badge](docs/investigate-stamp.png) | ![TRAPDOOR 3D Three.js lattice reveal illuminating all accepted cards](docs/reveal-3d.png) |

---

## How to Play in 10 Seconds

1. **Read the three starter cards** the Verdict Machine already accepted.
2. **Lock your first instinct** (before touching any probe tokens — Tier 1 includes the true single atom among the chips so beginners can make an honest guess, while Tiers 2–5 reward spotting broader or narrower decoys).
3. **Spend up to 8 experiments**: pick a card in the `4 × 4 × 3` universe, **predict** whether the machine will **Accept** or **Reject**, then test it. Breaking your own first guess earns a `+15` breakthrough bonus.
4. **Build and submit the secret rule** (up to 3 attempts on the single-screen tabbed Logic Patchboard) — then watch the `4 × 4 × 3` Lattice illuminate across every accepted card and compare your reasoning against the community in the **Collective Atlas**.

---

## Why TRAPDOOR Exists

Most deduction games reward finding cards that confirm your hunch. TRAPDOOR targets **confirmation bias**:

- **Coincidence trap (Mon T1)**: starter cards align by coincidence; testing a card outside the overlap breaks it immediately.
- **Overfit trap (Tue T2, Thu T4)**: your first instinct is *broader* than the secret rule, so probing inside your rule soon turns up a rejection.
- **Underfit trap (Wed T3, Fri T3, Sat T5)**: your first instinct is *narrower* than the secret rule — every card inside your instinct gets accepted, so only testing *outside* your instinct can save you.
- **Double decoy (Sun T5)**: two plausible decoys mask a three-atom boolean rule.

---

## Verified Local Engineering & Architecture

- **Server-authoritative secrecy**: the secret `rule`, `decoys`, `editorial`, and 48-bit truth table stay on the server until an attempt finishes (`solved` or `jammed`). Official completion is required before unlocking Practice replays for that puzzle.
- **48-card universe (`4 × 4 × 3`)**: `circle`, `triangle`, `square`, `star` × `red`, `blue`, `yellow`, `green` × quantities `1, 2, 3`.
- **Guided Warm-Up (#000)**: unranked client-only onboarding puzzle (also available to logged-out visitors and replayable anytime).
- **Weekly Difficulty Calendar & Calibrated Bank (`bank/bank.json`)**: generated offline (`npm run bank`) and independently verified (`scripts/audit-bank.ts`) across 30 puzzles with bounded optimal par (`T1<=2`, `T2<=3`, `T3<=4`, `T4<=4`, `T5 underfit<=4`, `T5 double<=5`).
- **Live 2D / 3D Lattice & Collective Atlas**: pure `three` instanced `4 × 4 × 3` grid (lazy-loaded `<= 200 KB` gzip chunk) with BFS light-flood reveal, 2D Matrix fallback (`?lattice=2d` / `?lattice=3d` debug override), frame-time warmup guard, reduced-motion mode, and a screen-reader `<table class="sr-only">` (`LatticeTable`).
- **Accessibility & Zero External Network**: colour-blind-safe emerald `ACCEPT ✓` and crimson `REJECT ✗` shapes/labels, visible geometry labels, high-contrast WCAG pairs (`npm run budgets`), self-hosted `.woff2` fonts, synthesized Web Audio (`Mute` toggle), and `permissions.http.enable: false`.

---

## Reddit Integration & Privacy (Pending Live Upload Checks)

- **Reddit identity & Redis storage**: reads Reddit `userId` and username via `@devvit/web/server`. Stores only `userId`, opt-in display preference (`hideMe`), game attempts, scores, streak, badges, and UI settings. Never email, phone, real name, IP, or location.
- **Spoiler-free thread sharing & subreddit opt-in**: formatted spoiler-free trace with copy-to-clipboard + selectable-text fallback, plus two-step confirmed reply via `runAs: 'USER'` and subreddit join button (`subscribeToCurrentSubreddit`). Live Reddit behavior of unpublished user actions, Snoovatar loading, scheduled cron posts, and mobile Reddit WebViews are tracked in [PHONE_TEST.md](PHONE_TEST.md).

---

## Development & Verification

### Prerequisites

- Node.js `>= 24.0.0` (see `package.json`)
- Devvit CLI (`npm run login` -> `devvit login`) for private hackathon upload (`npm run deploy`)

### Key Commands

```bash
# Install dependencies
npm install

# Run full verification gate (typecheck + eslint + vitest + vite build + budgets + independent bank audit)
npm run check

# Run local interactive simulator (http://localhost:3000)
npm run local

# Regenerate & validate the 30-puzzle bank (bank/bank.json)
npm run bank

# Run contrast & gzip bundle budget checks only
npm run budgets
```

### Private Hackathon Upload (Never Publish Before Judging Ends)

```bash
npm run login
npm run deploy   # runs typecheck, lint, and devvit upload (keeps app private)
```

---

## Fonts & Audio Attribution

- **Fraunces** (display serif): bundled locally (`src/assets/fonts/fraunces-var.woff2`), SIL Open Font License 1.1 ([licenses/FRAUNCES-OFL.txt](licenses/FRAUNCES-OFL.txt)).
- **IBM Plex Sans** & **IBM Plex Mono**: bundled locally (`src/assets/fonts/plex-*.woff2`), SIL Open Font License 1.1 ([licenses/IBM-PLEX-OFL.txt](licenses/IBM-PLEX-OFL.txt)).
- **Audio & parchment texture**: procedurally synthesized via Web Audio API (`src/client/audio/sound.ts`) and deterministic local PNG generator (`scripts/gen-noise.ts` -> `src/assets/noise.png`).
