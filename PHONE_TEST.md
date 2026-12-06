# TRAPDOOR: WP9 Live Devvit & Phone Verification Script

Complete this checklist on a real Devvit private upload before submitting to the Reddit Game of the Day Hackathon. Record outcomes in [DECISIONS.md](DECISIONS.md) (VERIFY matrix) and paste the resulting links into [SUBMISSION.md](SUBMISSION.md).

> [!CAUTION]
> Keep the app **private and unpublished**. Upload with `npm run deploy` (`devvit upload`), and **never** run `devvit publish`.

---

## Pre-Flight

- Confirm `npm run check` passes cleanly (`0` failures).
- Have ready: a desktop browser, **one iPhone** (iOS Reddit app), **one Android phone** (Android Reddit app), plus an incognito/logged-out browser session and optionally a second Reddit test account not yet subscribed to the test subreddit.

---

## Step-by-Step Checklist

1. **Authenticate & upload privately (`npm run login`, `npm run deploy`)**
   - Run `npm run login` (`devvit login`) in the repository root.
   - Run `npm run deploy` (`npm run test:types && npm run lint && devvit upload`).
   - Confirm `trapdoor-descent` uploads privately without publishing, and copy the Developer Portal app link into [SUBMISSION.md](SUBMISSION.md).

2. **Create a public test subreddit (`< 200` members) & install the app**
   - Create or choose a **public** subreddit with fewer than `200` members (readable without sign-in or approval, so judges can open it).
   - Install your uploaded `trapdoor-descent` version onto that subreddit and verify `/internal/triggers/on-app-install` completes cleanly in `devvit logs`.

3. **Seed the 4 demo posts & verify moderator menu actions**
   - From the subreddit moderator menu, run **`Seed demo posts (4 puzzles)`** (`/internal/menu/seed-demo`).
   - Verify 4 posts appear in sequence with valid permalinks (no malformed `t3_` prefix) and pinned app comments (`runAs: 'APP'`, distinguished sticky):
     1. `#001 · Monday` (`pz-001`, Tier 1 `coincidence`, par `1`)
     2. `#002 · Tuesday` (`pz-002`, Tier 2 `overfit`, par `2`)
     3. `#017 · Wednesday` (`pz-017`, Tier 3 `underfit`, par `2`) -> **Copy this URL as the Judge Demo Link in [SUBMISSION.md](SUBMISSION.md)**
     4. `#020 · Saturday` (`pz-020`, Tier 5 `underfit`, par `3`)
   - Optionally smoke-test **`Create TRAPDOOR post (today)`** and **`Create TRAPDOOR post (pick puzzle)`** to confirm moderator post creation and navigation work cleanly.

4. **Inline Splash & Expanded Launch (`default` -> `game`)**
   - Open the `#017 · Wednesday` post on Desktop, iPhone, and Android.
   - Verify the inline splash (`splash.html`) paints quickly with zero vertical scroll, renders the 3 starter cards, day header, countdown, and tier pips, and opens the expanded experience (`requestExpandedMode(event, 'game')`) cleanly when tapping **Start investigating**.

5. **Logged-Out Visitor Check**
   - Open one seeded post while signed out (incognito desktop or logged-out Reddit session).
   - Verify it presents Warm-Up `#000` cleanly (`tutorialOnly`), never leaks secret rule state, and invites Reddit sign-in without errors.

6. **iPhone Playthrough (`~390×844` class) — Warm-Up `#000` through `#017 · Wednesday`**
   - Signed into Reddit on iPhone, finish Warm-Up `#000` (verify the `"Red cards"` chip is selectable).
   - Check the Profile sheet shows your Reddit username (`u/{username}`) and either loads your Snoovatar image or displays the fallback monogram cleanly.
   - Check Briefing layout, lock a hypothesis, run Accept/Reject predictions in Investigate, trigger a counterexample breakthrough (`+15` badge + log marker), and inspect the Logic Patchboard (`Theory` screen) for zero unwanted scrolling.

7. **Practice Replay Lock Check (Anti-Leak Verification)**
   - Before solving `#020 · Saturday`, open **Practice** (key icon in header).
   - Confirm `#020` is **not** unlocked (empty state `"Finish a machine to unlock replays."` before any puzzle is finished; unfinished puzzles never start in Practice).
   - After finishing `#017 · Wednesday`, verify `#017` unlocks in Practice and replaying it does **not** alter official scores, streak, badges, or leaderboard entries.

8. **Tier 5 Tabbed Patchboard & Android Playthrough (`~360–412 px` wide)**
   - On Android, open `#020 · Saturday` (Tier 5).
   - Verify Briefing, Investigate, and the `A / B / C` tabbed Patchboard fit within the viewport with zero horizontal clipping and the `"Test my theory"` submit bar stays visible at the bottom.
   - Refresh/reopen the post after progress or completion and confirm Redis restores the exact persisted state.

9. **Live 3D Lattice, Fallback & Override Check (`Reveal` + `Atlas`)**
   - Reach **Reveal** and **Atlas** on both iPhone and Android.
   - Confirm the Three.js `4 × 4 × 3` WebGL lattice loads without immediately dropping to 2D during shader warmup, shows accepted card illumination and the Specimen Inspector, and leaves room cleanly in Atlas (`350px` canvas + Legend + Crowd Metrics).
   - Toggle **Reduced Motion** in Settings (or verify `?lattice=2d` / `?lattice=3d` in mobile-responsive browser dev tools) to confirm the 2D Matrix fallback (`LatticeMini2D`) works cleanly.

10. **User-Action Comment (`runAs: 'USER'`), Sticky Target & Clipboard Fallback (`ResultsScreen`)**
    - On `ResultsScreen`, tap copy-trace and verify **both** clipboard copy (`navigator.clipboard.writeText`) and the read-only `<textarea>` fallback work inside the mobile Reddit WebView.
    - Trigger thread sharing: verify the two-step confirmation preview clearly shows `u/{username}` attribution and posts a spoiler-free reply under the app's distinguished sticky comment.
    - If Reddit restricts `runAs: 'USER'` on an unpublished install, verify the inline error message and copy fallback handle it gracefully without breaking the screen.

11. **Subreddit Subscribe (`subscribeToCurrentSubreddit`)**
    - From an account not subscribed to the test subreddit, tap the subscribe prompt on `ResultsScreen`.
    - Confirm either subreddit membership succeeds or the fallback message (`"Join directly from the subreddit banner."`) displays cleanly.

12. **Accessibility, Audio Mute & Zero External Network Check**
    - In Settings, verify **High Contrast** (`hc`), **Reduced Motion**, **Color-blind cues**, and header **Mute** toggle work and persist after reload.
    - Increase phone system font size (`Dynamic Type` / Android Font Size) and check that controls remain reachable without horizontal overflow or clipped text.
    - In desktop browser DevTools Network tab (inside the Devvit WebView frame), verify `0` external network calls leave Reddit/Devvit (`permissions.http.enable: false`).

13. **Scheduler Verification & Post-Test Lock**
    - Inspect `devvit logs` around the `rollup` (`*/10 * * * *`) and `daily-post` (`0 0 * * *` UTC) triggers to verify scheduled jobs run cleanly with zero lock errors.
    - Record all WP9 results in [DECISIONS.md](DECISIONS.md), add your test count and live links to [README.md](README.md) and [SUBMISSION.md](SUBMISSION.md), and leave the unpublished app + test subreddit + 4 seeded posts live through **December 16, 2026 at 6:00 pm PT**.
