# TRAPDOOR — Hackathon Submission Package

Complete the `[TBD during WP9]` fields right after finishing [PHONE_TEST.md](PHONE_TEST.md), then paste into Devpost before the deadline.

---

## Deadlines & Live Requirements

- **Hackathon Submission Deadline:** **Tuesday, December 8, 2026 at 6:00 pm PT** (**Wednesday, December 9, 2026 at 7:30 am IST** — plan to submit by **10:00 pm IST on December 8**).
- **Developer Feedback Survey:** Submit the hackathon developer feedback form **before December 8, 2026 at 6:00 pm PT**.
- **Keep Everything Live:** Keep the **private/unpublished** app upload (`trapdoor-descent`), the public `< 200`-member demo subreddit, and all demo posts live and playable through **December 16, 2026 at 6:00 pm PT**.
- **Publication Rule:** **Never** run `devvit publish` for the hackathon build. Submit the private uploaded listing + public `< 200`-member test subreddit links.

---

## Required Submission Links

| Item | Link / Value | Notes |
|---|---|---|
| App Developer Portal Listing | `[TBD during WP9 — e.g. https://developers.reddit.com/apps/trapdoor-descent]` | Private uploaded version (`npm run deploy`), **not** published |
| Public Test Subreddit (`< 200` members) | `[TBD during WP9 — https://www.reddit.com/r/<your-test-sub>/]` | Must be public so judges can open without approval |
| **Judge Demo Post (Link First)** | `[TBD during WP9 — #017 · Wednesday (Tier 3, underfit, par 2)]` | Best single-post intro (`red or quantity 1`); crisp 60s win arc |
| Seeded Demo Post #1 (Tier 1) | `[TBD during WP9 — #001 · Monday (Tier 1, coincidence, par 1)]` | Gentle starter-coincidence showcase |
| Seeded Demo Post #2 (Tier 2) | `[TBD during WP9 — #002 · Tuesday (Tier 2, overfit, par 2)]` | Overfit / narrowing showcase |
| Seeded Demo Post #4 (Tier 5) | `[TBD during WP9 — #020 · Saturday (Tier 5, underfit, par 3)]` | Three-clause capstone (`A AND (B OR C)` / `(A AND B) OR C`) |
| GitHub Repository (`README.md` at root) | `https://github.com/Krishna757-Cyber/TRAPDOOR` | Contains root [README.md](README.md) with game rules & play guide |
| Demo Video (`< 60s`) | `[TBD after recording WP9 footage]` | Follow shot list below |
| Uploaded Screenshots | `docs/splash.png`, `docs/investigate-stamp.png`, `docs/reveal-3d.png` | Verified real renders committed in repo |

---

## Repo Screenshots (`docs/`)

1. **Inline Splash (`docs/splash.png`)**: `TRAPDOOR` brass-and-midnight Reddit inline post view showing the three accepted starter cards, daily issue number, tier pips, reset timer, and **Start investigating** CTA (`<= 6.5 KB` gzip total inline splash).
2. **Verdict Machine & Counterexample (`docs/investigate-stamp.png`)**: Expanded mobile investigation deck (`#017 · Wednesday`) mid-run showing a **Counterexample (`+15`)** breakthrough stamp breaking the player's initial guess inside the `4 × 4 × 3` universe.
3. **3D Lattice Reveal (`docs/reveal-3d.png`)**: Interactive Three.js `4 × 4 × 3` Lattice illuminating all cards accepted by the secret rule immediately upon solving, paired with step-by-step discovery replay and comparison metrics.

---

## `< 60s` Demo Video Shot List (Target: 52–56 seconds)

- **0:00 – 0:08 | Hook & Inline Post (`docs/splash.png`)**: Show a real Reddit post inside the test subreddit. Voiceover / caption: *"Most deduction games reward confirming your guess. TRAPDOOR rewards breaking it."* Tap **Start investigating**.
- **0:08 – 0:16 | Briefing & First Guess**: Show the three accepted starter cards in the brass Verdict Machine window, tap **Lock a first instinct** (e.g., an underfit hunch on `#017 · Wednesday`), and lock it before any probes.
- **0:16 – 0:28 | Experiments & Counterexample (`docs/investigate-stamp.png`)**: Test one confirming card (**Accept `✓`**), then deliberately test a card *outside* your instinct (`Reject` prediction -> machine stamps **`ACCEPT` + `COUNTEREXAMPLE · +15`**).
- **0:28 – 0:39 | Tabbed Logic Patchboard**: Switch to the **Patchboard**, flip cleanly across clause tabs without scrolling, check the live consistency counter (`X / N clues consistent`), and tap **Test my theory**.
- **0:39 – 0:50 | 3D Lattice Reveal & Collective Atlas (`docs/reveal-3d.png`)**: Watch the Three.js `4 × 4 × 3` Lattice flood-light accepted cards, then swipe/tap into **Atlas** showing crowd break points and first guesses.
- **0:50 – 0:56 | Reddit Thread Reply & Outro**: Tap thread share (confirm preview under `u/{username}`), cut briefly to the spoiler-free comment posted directly inside the Reddit thread under the sticky post comment, and end on `"TRAPDOOR: Be wrong on purpose."`

---

## Devpost Submission Draft (Verified Facts Only)

> Fill `[N]` with your actual logged-in phone/friend tester count after running WP9 in [PHONE_TEST.md](PHONE_TEST.md).

### Project Title
**TRAPDOOR: The Daily Descent**

### Elevator Pitch
*Be wrong on purpose.* A daily scientific deduction puzzle inside Reddit posts that turns confirmation bias into the core mechanic.

### Inspiration
Classic induction puzzles like *Eleusis* and Wason's `2-4-6` rule discovery task demonstrated a timeless cognitive trap: people test examples that *agree* with their first theory instead of testing examples capable of refuting it. We built **TRAPDOOR** natively for Reddit so a whole subreddit hits that daily cognitive blind spot together in under two minutes — cleanly, authoritatively, and without spoilers.

### What It Does
Every day at `00:00 UTC`, TRAPDOOR presents a brass-and-midnight **Verdict Machine** hiding a secret logical rule across a deterministic `4 × 4 × 3` universe (`circle`, `triangle`, `square`, `star` × `red`, `blue`, `yellow`, `green` × `1, 2, 3`):

1. **Inspect 3 accepted starters** on the lightweight Reddit inline splash (`splash.html`, `6.5 KB` gzip).
2. **Lock a first instinct** before touching any experiment tokens — beginners get a fair Tier 1 guess chip alongside plausible distractors on Mondays, while harder weekdays plant calibrated *coincidence*, *overfit*, *underfit*, and *double decoy* traps.
3. **Run up to 8 predicted experiments**: predict **Accept** or **Reject** for any card. Disproving your own hunch triggers a **Counterexample (`+15`)** breakthrough.
4. **Build the secret rule on the no-scroll Patchboard** (`C1 / C2` or `A / B / C` tabs for 3-atom rules) with live evidence consistency feedback and up to 3 attempts.
5. **Explore the 3D Lattice & Collective Atlas**: watch the lazy-loaded Three.js `4 × 4 × 3` crystal illuminate every accepted card, compare your break turn and first instinct against the subreddit in Atlas, inspect an **educational reasoning profile** for the day's trap family, and post a spoiler-free verdict trace back to the Reddit thread (`runAs: 'USER'`).

### How We Built It (Devvit Web & Engineering Architecture)
- **Devvit Web Stack (`@devvit/web@0.15.4`)**: `React 19` + strict `TypeScript` + `Vite 8` client paired with an authoritative `Hono` backend, `Redis` state persistence, Devvit Moderator Menu actions (`Create today`, `Pick puzzle`, `Seed 4 demo posts`), `onAppInstall`, and `daily-post` / `rollup` cron tasks.
- **Zero-Spoiler Authoritative Server & Replay Protection**: Secret rules, decoys, editorials, and 48-bit truth masks never reach the client before `solved` or `jammed`. Practice mode blocks uncompleted puzzles (`403 NOT_FINISHED`) so nobody can scout answers early, unlocking replays only after official completion.
- **30-Puzzle Calibrated Bank + Independent Auditor**: Puzzles are generated offline via constrained search and double-checked by an independent evaluator (`scripts/audit-bank.ts`) ensuring exact trap subset mathematics, zero chip leaks on Tiers 2–5, and capped optimal solving par (`T1<=2`, `T2<=3`, `T3<=4`, `T4<=4`, `T5 underfit<=4`, `T5 double<=5`).
- **Mobile-First Budgets & Progressive 3D**:
  - Inline splash: `6.5 KB` / `12.0 KB` gzip budget (`splash.ts` uses zero React and zero runtime `zod`).
  - Expanded core bundle: `125.4 KB` / `250.0 KB` gzip budget.
  - Lazy Three.js lattice chunk: `135.6 KB` / `200.0 KB` gzip budget (with WebGL warmup protection, `Reduced Motion` / `?lattice=2d` 2D fallback, and screen-reader `<table class="sr-only">`).
  - Self-hosted subsetted fonts (`Fraunces`, `IBM Plex Sans`, `IBM Plex Mono`): `119.7 KB` / `200.0 KB` (`permissions.http.enable: false` — zero external requests at runtime).
  - Accessibility: `14/14` contrast checks pass (`>= 4.5:1` text / `>= 3:1` UI), colour-blind-safe `ACCEPT ✓` / `REJECT ✗` cues, modal focus traps, roving arrow-key tablists, High Contrast toggle, and `200%` text scaling verified at `360px`.
- **Privacy by Design**: Uses Reddit-native `userId` and `username` only — no email, phone, IP, analytics beacons, or external servers.

### Challenges We Ran Into
- Fitting three-clause rule construction (`A AND (B OR C)` and `(A AND B) OR C`), live clue strips, and pinned submission controls onto `360×640` mobile WebViews with zero vertical scrolling — solved by refactoring the Patchboard into compact tabbed clauses with live consistency counters.
- Preventing mobile WebGL shader warmup frames from tripping the FPS fallback (`FrameTimeGuard`) — resolved with a startup frame/millisecond warmup grace window and lower DPR caps while keeping full 2D & accessible table fallbacks intact.
- Handling Devvit `0.15.4` Redis `NX` return semantics (`""` vs `undefined`), `t3_` post-ID permalink formatting, and atomic expiring daily post locks so cron and menu seeding stay strictly idempotent.

### Verification Summary
- Automated gate (`npm run check`): TypeScript strict check, ESLint, `33` Vitest unit/integration/UI tests across `5` files, production Vite build (with client source maps stripped), WCAG contrast & gzip budget verification (`14/14`), and full `30`-puzzle independent bank audit all pass cleanly.
- Headless Chromium verification (`390×844` and `360×640` with SwiftShader WebGL): zero unwanted page scroll across Briefing and Theory Tiers 1–5, active 3D WebGL Lattice on Reveal & Atlas, High Contrast + Reduced Motion toggles, and zero horizontal overflow at `200%` text zoom.
- Real-device Reddit phone verification (`[N]` testers completed [PHONE_TEST.md](PHONE_TEST.md)): `[TBD during WP9 — record exact iPhone & Android models/outcomes after testing]`.

### What's Next
- Expand the puzzle bank beyond 30 handcrafted calendar slots with community-themed weekly packs after judging concludes, and tune crowd insight thresholds once real subreddit participation scales past early cohorts.
