# ScrollBreak — Anti-Doomscroll Chrome Extension

**ScrollBreak** is a privacy-first Chrome Extension built with **React, Vite, Tailwind CSS, TypeScript, and OGL** that prevents desktop doomscrolling on **Instagram Reels** and **YouTube Shorts** while keeping **Instagram Direct Messages** (and single chat-shared Reels) completely accessible.

---

## Architecture Highlights

- **Platform-Adapter Pattern (`src/content/adapters/`)**:
  - `base.ts`: Shared SPA route listener (`pushState` / `replaceState` MAIN-world bridge + `popstate` + fallback poll), media pause/mute guard that remembers and restores original mute states when navigating away.
  - `instagramState.ts` & `instagram.ts`: Smart **Chat-Safe Mode** state machine tracking `/direct/*` origin clicks, `document.referrer`, sidebar nav exclusion, immediate scroll-past triggers (`wheel`, `ArrowDown` / `j`, Next button, DOM video swap, or URL change), plus **Home feed (`/`)** video/Reel tracking and optional strict Home → DMs redirect when capped.
  - `youtube.ts`: SPA tracking via `yt-navigate-finish` + scoped `MutationObserver` for `/shorts/*`, plus **YouTube Home Shorts shelf** hide/show toggle and Home Shorts click blocker (on by default).
  - `registry.ts`: Adapter factory & registry (`PLATFORM_REGISTRY` in `src/core/constants.ts`).
- **Shadow DOM Overlay (`src/content/overlay/`)**: Isolated Shadow DOM React mount with `rem`-to-`px` normalization, per-platform 4-corner placement (`top-left` default for Instagram, `bottom-right` default for YouTube), toast notices, and non-dismissible lockout screen.
- **Friction / Punishment Gate (`src/core/punishment.ts`, `src/components/PunishmentModal.tsx`)**: Requires manually typing a confession phrase (cut/copy/paste/drop/autofill blocked) before resetting daily/session limits, relaxing caps, shortening cooldowns, or pausing active guardrails.
- **Local-Only Persistence (`src/core/`)**:
  - `chrome.storage.sync` for settings/limits (live-synced across open tabs via `chrome.storage.onChanged`).
  - `chrome.storage.local` for session buckets, cooldown timers, and local-only activity stats. Zero external network calls or telemetry.
- **Industrial Minimalist UI**:
  - Interactive WebGL **WarpText** brand mark powered by `ogl` (`prefers-reduced-motion` aware).
  - `340px` Popup quick panel (`popup.html`) and full Guardrail Dashboard (`options.html`).

---

## Build & Load in Chrome

### 1. Install Dependencies & Build
```bash
npm install
npm run build
```
This runs `tsc --noEmit` followed by `vite build`, generating the ready-to-load extension bundle inside `dist/`.

Optional checks:
```bash
npm run typecheck
npm test
```

### 2. Load Unpacked into Chrome / Chromium / Brave
1. Open `chrome://extensions` (or `brave://extensions`).
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select the generated `dist/` folder (`./dist`).

---

## Edge-Case Verification Checklist

1. **DM Single-Reel Exemption at `0 Remaining`**:
   - Consume your session quota on Instagram Reels until `0 remaining` / locked out.
   - Click **Go to DMs** (or navigate to `instagram.com/direct/inbox/`) and open a Reel sent inside a chat thread.
   - **Expected**: The single Reel plays freely with `IG • CHAT-SAFE • EXEMPT` in the corner HUD without incrementing or locking.
2. **Multiple Individual DM Reels**:
   - Return to the DM thread (`Back` or `/direct/t/...`) and open a *different* shared Reel.
   - **Expected**: The second single Reel also remains exempt and playable.
3. **Scroll-Past Trigger**:
   - While viewing a DM-opened Reel, scroll down (`wheel`), press `ArrowDown` or `j`, or swipe/navigate to the next Reel without returning to `/direct/`.
   - **Expected**: Exemption expires immediately. If at `0 remaining` / locked, the Lockout Overlay engages right away and pauses/mutes the video; otherwise Doomscroll Mode resumes counting.
4. **YouTube Shorts Tracking & Loop Deduplication**:
   - Open YouTube Home (`/`) → navigate to Short 1 (`/shorts/<id1>`) → let it loop → advance to Short 2 (`/shorts/<id2>`).
   - **Expected**: Counter increments once for Short 1, stays flat while Short 1 loops, and increments again for Short 2. Opening `/watch?v=...` removes the HUD and leaves regular videos untouched.
5. **Live Limit Update Across Active Tabs**:
   - Leave an active Reels or Shorts tab open (e.g., locked at `5 / 5` under Strict mode).
   - Open the ScrollBreak Popup and switch the cap from `5` to `8`.
   - **Expected**: The active tab unlocks immediately (`3 / 8 LEFT`) without refreshing the page.
