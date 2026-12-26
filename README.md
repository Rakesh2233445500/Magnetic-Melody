<div align="center">

<br />

# ✦ MAGNETIC MELODY ✦

### *Sanctuary of Resonance — A 3D Harmonic Temple Experience*

**Hold to attract sacred temple bells. Release to repel them skyward into pentatonic resonance.**

<br />

[![Live Demo](https://img.shields.io/badge/▶_PLAY_LIVE-GitHub_Pages-f5c451?style=for-the-badge&labelColor=1a130b)](https://rakesh2233445500.github.io/Magnetic-Melody/)
[![YouTube Playables](https://img.shields.io/badge/YouTube_Playables-SDK_v1_Ready-ff3d3d?style=for-the-badge&logo=youtube&logoColor=white&labelColor=1a130b)](https://developers.google.com/youtube/gaming/playables)
[![Three.js](https://img.shields.io/badge/Three.js-0.186.1-7cf4ff?style=for-the-badge&logo=threedotjs&logoColor=white&labelColor=1a130b)](https://threejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-8ec5ff?style=for-the-badge&logo=typescript&logoColor=white&labelColor=1a130b)](https://www.typescriptlang.org/)

<br />

> *50+ escalating levels • Procedural cathedral acoustics • Daily Vertical Trials • Night-sky constellations*

<br />

</div>

---

## 🏮 Overview

**Magnetic Melody** is a meditative yet thrilling 3D WebGL rhythm-physics game built with **Three.js**, **Web Audio API**, and **TypeScript**, fully integrated with the **YouTube Playables SDK (v1)** and bundled into a single CSP-compliant ES module.

Suspend floating sacred bells above a sunlit sandstone dais using magnetic charge pulses. Time your releases to chain pentatonic chimes, bloom **Lotus Shrines**, awaken **Ancient Mystic Altars**, illuminate **Night-Sky Constellations**, outpace your **Pilgrim Ghost** in **Daily Vertical Trials**, and dodge **Cursed Iron Bells**.

---

## ✨ Key Features

<table>
  <tr>
    <td width="50%">
      <h3>🔔 Tactile Magnetic Physics</h3>
      Hold to charge your magnetic field and pull sacred bells inward; release to send an ascending pulse that chimes bells across 8 harmonic lanes — including <b>Gold</b>, <b>Bronze</b>, <b>Crystal</b>, <b>Inverted</b>, and <b>Cursed Iron</b> bells.
    </td>
    <td width="50%">
      <h3>🎶 Cathedral Web Audio Engine</h3>
      Procedural multi-voice bell synthesis routed through dual convolver reverbs, a 10.5s cosmic cavern dome, stereo ping-pong temple echoes, altitude-scaled crystalline shimmer tails, and dynamic pentatonic chord shifts.
    </td>
  </tr>
  <tr>
    <td width="50%">
      <h3>🌌 50+ Levels & Stage Themes</h3>
      Progress seamlessly through <b>Sunlit Sanctuary</b>, <b>Twilight</b>, <b>Monsoon</b> (with thunder & rain ambiance), and <b>Celestial Summit</b> realms with selective bloom and ACES Filmic color grading.
    </td>
    <td width="50%">
      <h3>🕊️ Living Temple Systems</h3>
      Unlock <b>Lotus Shrine Chains</b>, <b>Temple Spirit</b> power-ups (<i>Cursed Ward</i>, <i>Feather Fall</i>, <i>Wide Field</i>), <b>Mystic Altar</b> blessings, <b>Ancestral Spirit Guides</b>, <b>Mantra Chime Mode</b>, and <b>Constellations</b>.
    </td>
  </tr>
  <tr>
    <td width="50%">
      <h3>📅 Daily Vertical Trials & Ghosts</h3>
      UTC-seeded daily modifiers with crosswinds, swirling gusts, low/heavy gravity pockets, mastery tiers (<i>Bronze → Celestial</i>), celebratory fireworks, and compact recorded <b>Pilgrim Ghost</b> replays.
    </td>
    <td width="50%">
      <h3>📱 Cross-Platform Ready</h3>
      Responsive portrait/landscape camera framing, safe-area inset HUD, pointer/touch/keyboard/gamepad support, and a self-contained zero-CDN bundle that runs cleanly inside sandboxed iframes and GitHub Pages.
    </td>
  </tr>
</table>

---

## 🎮 Controls

| Input | Action |
| :---: | :--- |
| **Click / Touch & Hold** | Charge magnetic field & attract sacred bells (*repels Inverted bells*) |
| **Release** | Unleash magnetic pulse to propel bells upward & bloom Lotus Shrines |
| **`Space` / `↑` / `W`** | Hold to charge / release to pulse (also starts & retries runs) |
| **`M`** | Toggle Sound On / Off |
| **Gamepad `A` / `RT` / `RB`** | Hold to attract / release to repel |

---

## 🧩 YouTube Playables SDK (v1) Integration

This project ships with a complete, CSP-compliant YouTube Playables SDK integration in [`src/ytPlayables.ts`](src/ytPlayables.ts) and [`src/ytgame.d.ts`](src/ytgame.d.ts). The official SDK script (`https://www.youtube.com/game_api/v1`) loads strictly **before** any game code in [`index.html`](index.html), and `window.ytgame` is never overridden.

| Category | API | Status | Behavior |
| :---: | :--- | :---: | :--- |
| **Lifecycle** | `ytgame.game.firstFrameReady()` | ✅ | Fired once immediately after the first rendered frame |
| **Lifecycle** | `ytgame.game.gameReady()` | ✅ | Fired strictly after loading completes & title UI is interactive |
| **Environment** | `ytgame.IN_PLAYABLES_ENV` | ✅ | Gates cloud save vs local fallback cleanly |
| **Audio** | `ytgame.system.isAudioEnabled()` | ✅ | Initializes Web Audio + ambient track mute state on boot |
| **Audio** | `ytgame.system.onAudioEnabledChange()` | ✅ | Immediately syncs host mute/unmute without mutating user save |
| **Pause/Resume** | `ytgame.system.onPause()` / `onResume()` | ✅ | Freezes loop, suspends audio, shows pause overlay & flushes save |
| **Cloud Save** | `ytgame.game.loadData()` / `saveData()` | ✅ | Single UTF-16 verified JSON envelope (`<= 3 MiB`), always awaits `loadData()` before saving |
| **Localization** | `ytgame.system.getLanguage()` | ✅ | Drives 9-language UI (`en`, `es`, `fr`, `de`, `pt`, `ja`, `ko`, `zh`, `hi`) — never stored in save |
| **Engagement** | `ytgame.engagement.sendScore()` | ✅ | Reports consistent integer Harmony Score (`pts`) on run end |
| **Engagement** | `ytgame.engagement.openYTContent()` | ✅ | Ready-to-use wrapper for opening videos or Playables |
| **Health** | `ytgame.health.logError()` / `logWarning()` | ✅ | Rate-limited hooks on `error` & `unhandledrejection` |
| **Ads** | `ytgame.ads.requestInterstitialAd()` | ✅ | Triggered at natural breakpoint between runs (**Play Again**) |
| **Ads** | `ytgame.ads.requestRewardedAd()` | ✅ | Opt-in **Second Wind** button (`magnetic-melody-second-wind-v1`) |

> **Fast Load & CSP Clean Build:** External CDN import maps have been removed; Three.js (`0.186.1`) and all post-processing/loader addons are bundled locally into `dist/bundle.js` (`~984 KB` minified). All 6 PBR sandstone textures are optimized as **WebP** (`11.63 MB → 0.89 MB`, **92.4% smaller**), keeping every individual asset under 512 KiB and cutting the initial bundle size dramatically for sub-5-second `gameReady()`.

---

## 🛠️ Project Structure

```text
Magnetic-Melody/
├── index.html              # Root entry point (loads YouTube Playables SDK before bundle)
├── dist/
│   └── bundle.js           # Self-contained minified ES module bundle (Three.js + game)
├── assets/
│   ├── audio/              # Looping ambient temple soundscape (temple_ambient.mp3)
│   ├── fonts/              # Spectral & SpaceMono local TTF fonts
│   ├── models/             # temple_bell.glb, monk.glb, dais.glb
│   └── textures/           # PBR sandstone floor & stone wall textures
├── src/
│   ├── main.ts             # Game loop, UI, SDK lifecycle, ads, & state orchestration
│   ├── ytPlayables.ts      # YouTube Playables SDK v1 bridge wrapper
│   ├── ytgame.d.ts         # TypeScript ambient definitions for ytgame
│   ├── i18n.ts             # BCP-47 localization driven by ytgame.system.getLanguage()
│   ├── platform.ts         # Unified cloud save envelope + Daily Ghost persistence
│   ├── audio.ts            # Procedural Web Audio cathedral synthesizer
│   ├── bells.ts            # Bell physics, lanes, special kinds & Second Wind rescue
│   ├── templeScene.ts      # 3D sandstone shaft, lighting, fog & dynamic stage themes
│   ├── postfx.ts           # ACES grading & sharpen shader pass
│   ├── dailyTrial.ts       # UTC-seeded wind gusts, gravity pockets & mastery tiers
│   ├── pilgrimGhost.ts     # Compact ghost recorder & replay system
│   ├── lotusShrines.ts     # Chainable blooming lotus boost shrines
│   ├── mysticAltars.ts     # High-altitude chord-activated altar blessings
│   ├── constellations.ts   # Upper-shaft star constellations
│   ├── ancestralGuides.ts  # Celestial rescue spirit guides
│   └── ...                 # Spirits, mantra mode, particles, trails, fireworks, types
├── package.json
├── tsconfig.json
└── LICENSES.txt
```

---

## 🚀 Local Development & Build

### Prerequisites
- **Node.js** 18+ (tested on Node 26)

### Commands

```bash
# 1. Install dependencies
npm install

# 2. Type-check TypeScript (strict mode)
npm run typecheck

# 3. Build self-contained CSP-compliant bundle
npm run build
```

Serve the repository root with any static HTTP server (for example `npx serve .` or `python -m http.server 8080`) and open `http://localhost:8080` in your browser. Outside YouTube Playables, the SDK gracefully operates in local no-op mode with `localStorage` fallback.

---

## 🧪 Testing on YouTube Playables Test Suite

1. Open the [YouTube Playables Test Suite](https://developers.google.com/youtube/gaming/playables/test_suite).
2. Point it to your local server URL or upload the packaged `Magnetic_Melody_YTPlayables.zip`.
3. To catch CSP violations locally in Chrome DevTools Overrides, override the `Content-Security-Policy` response header on `index.html` with the official header from the [Test Suite Guide](https://developers.google.com/youtube/gaming/playables/reference/test_suite_guide).

---

## 📜 Licenses

All third-party assets, fonts (`Spectral`, `SpaceMono` under SIL OFL), and libraries (`Three.js` under MIT) are credited in [`LICENSES.txt`](LICENSES.txt).

---

<div align="center">

Made with resonance and precision • **[Play Live on GitHub Pages →](https://rakesh2233445500.github.io/Magnetic-Melody/)**

</div>
