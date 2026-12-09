# State Conquest (نبرد ایالت‌ها)

A fast, real-time territory conquest strategy game inspired by **State.io**, built with **Next.js (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, and a high-DPI **HTML5 Canvas** engine.

The user interface is presented in **Persian (RTL)** with the **Vazirmatn** typeface, while the codebase and documentation are written cleanly in **English**.

---

## Features

- **Database-Free Password Multiplayer (Single URL)**
  - No separate room links required — both players use the same main page (`/`).
  - Create a room with any custom or auto-generated password; another player enters the exact same password to join immediately.
  - Automatic normalization of Persian (`۰-۹`), Arabic (`٠-٩`), and Latin (`0-9`) numerals so players on different keyboard layouts connect seamlessly.
- **High-Concurrency Sharded File Storage**
  - Designed to manage thousands of concurrent rooms without a database.
  - Room IDs are derived from SHA-256 hashes of normalized passwords and distributed across **256 shard directories** (`00`–`ff`) under `os.tmpdir()/state-conquest-rooms` (configurable via `STATE_ROOMS_DIR`).
  - Uses per-room async lock queues, atomic temp-file + `rename` writes (with Windows retry safety), an in-memory LRU hot cache with `mtime` validation, and opportunistic TTL garbage collection.
- **Authentic State.io Gameplay & Controls**
  - **Drag-to-Attack / Reinforce**: Drag smoothly with mouse or touch from your territory to any target.
  - **Multi-Territory Chain Drag**: Sweep across multiple owned territories while dragging to unleash a synchronized multi-front assault.
  - **Quick Controls**: Double-tap/double-click any owned territory (or press `A`) to select all your territories; toggle troop dispatch ratio (`50%`, `75%`, `100%`) or hold `Shift` / right-click for quick 50% splits.
  - **Staggered Troop Waves & Mid-Air Clashes**: Marching armies stream across the map in wave packets and clash dynamically when opposing forces cross paths.
- **4-Tier Tactical AI Bot & Multiple Formats**
  - Play **1v1 vs Bot** or **4-Faction Free-for-All** (1 Player vs 3 Bots).
  - Four difficulty levels: **Easy (آسان)**, **Medium (متوسط)**, **Hard (سخت)**, and **Master (استاد)**.
  - Adjustable single-player simulation speed (`1x`, `1.5x`, `2x`).
- **6 Distinct Balanced Maps**
  - Procedural Voronoi-clipped organic territory shapes with Capitals (crown), Fortresses (battlement), and Standard Provinces, each with distinct troop capacity and regeneration rates.
- **Synthesized Web Audio**
  - Lightweight built-in Web Audio API sound effects with one-click mute toggle and zero external media assets.

---

## Architecture Overview

```text
src/
├── app/
│   ├── layout.tsx                 # RTL fa-IR layout with Vazirmatn Google Font
│   ├── globals.css                # Tailwind v4 styles & dark tactical theme
│   ├── page.tsx                   # Single-entry page mounting GameApp
│   └── api/rooms/
│       ├── create/route.ts        # POST: create password-protected room
│       ├── join/route.ts          # POST: join room by password
│       ├── state/route.ts         # GET: deterministic simulation step + state sync
│       ├── action/route.ts        # POST: attack orders, map change, rematch, leave
│       └── stats/route.ts         # GET: lightweight store diagnostics
├── lib/
│   ├── game/
│   │   ├── types.ts               # Shared game & room TypeScript interfaces
│   │   ├── maps.ts                # 6 balanced maps + Voronoi polygon clipping
│   │   ├── engine.ts              # Deterministic 20Hz simulation engine
│   │   ├── ai.ts                  # 4-tier tactical AI controller
│   │   └── sound.ts               # Web Audio API sound synthesizer
│   └── server/
│       └── roomStore.ts           # Sharded file store, atomic writes, locking, LRU, GC
└── components/
    ├── GameApp.tsx                # Top-level game & multiplayer state controller
    ├── GameCanvas.tsx             # 60fps high-DPI interactive Canvas renderer
    ├── MainMenu.tsx               # Persian mode selector, map picker, password form
    ├── OnlineLobby.tsx            # Password waiting room & 3-second start countdown
    ├── GameHud.tsx                # Dominance bar, dispatch ratio, speed & audio HUD
    ├── MapPreviewCard.tsx         # Live SVG map layout preview cards
    └── ResultOverlay.tsx          # End-of-match statistics & instant rematch modal
```

### How Multiplayer Synchronization Works

1. Both clients run the same deterministic `stepSimulationTick` engine (`20 ticks/sec`) locally at 60fps for smooth movement and instant optimistic input response.
2. When a player launches troops, `POST /api/rooms/action` locks the room file, advances the authoritative server simulation from `lastTickAt` to `now`, applies the validated attack order, atomically writes the sharded JSON file, and returns the latest versioned snapshot.
3. Clients poll `GET /api/rooms/state` on a short interval with version monotonic checks (`snapshot.version >= lastAppliedVersion`) so out-of-order responses never cause flicker or rubber-banding.

---

## Getting Started

### Prerequisites

- Node.js 20+
- npm 10+

### Local Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. To test 2-player online mode locally, open two browser tabs at `http://localhost:3000`, create a room with a password in Tab 1, and join with the same password in Tab 2.

### Verification Commands

```bash
npm run typecheck
npm run lint
npm run build
```

---

## Deploying to Vercel

1. Push this repository to GitHub, GitLab, or Bitbucket.
2. Import the repository in [Vercel](https://vercel.com/new).
3. Framework preset is automatically detected as **Next.js** — no database or environment variables are required to deploy.
4. Click **Deploy**.

### Storage Notes for Serverless Deployments

- By default, rooms are stored in `os.tmpdir()/state-conquest-rooms` (`/tmp/state-conquest-rooms` on Vercel serverless functions).
- You can override the storage directory with the optional `STATE_ROOMS_DIR` environment variable when running on a VPS, Docker container, or dedicated Node.js server.
- Because serverless platforms like Vercel may scale horizontally across isolated ephemeral `/tmp` filesystems under heavy multi-region traffic, all persistence logic is cleanly encapsulated in `src/lib/server/roomStore.ts` so a shared storage backend can be swapped in without changing any API route or game logic.

---

## License

MIT
