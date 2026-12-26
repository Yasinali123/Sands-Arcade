# Sands Arcade — Online Multiplayer Platform

Browser arcade featuring 4 existing standalone HTML5 games upgraded with real Supabase authentication, guest-to-cloud progress migration, multiplayer race lobbies, server-validated match results, profiles, and global leaderboards.

> **Honesty note:** No fake multiplayer or simulated opponents are used. Live auth, rooms, realtime countdowns, and global leaderboards activate once you connect a real Supabase project via `assets/config.js`. Guest single-player mode works immediately offline.

---

## Project Structure

```text
d:/WEB/game/
├── index.html                  # Home portal (updated nav links)
├── main.html                   # Prince of the Sands (5 levels + progress/MP hooks)
├── game1-snake.html            # Desert Viper (endless + progress/MP hooks)
├── game2-breakout.html         # Sapphire Breaker (3 levels + progress/MP hooks)
├── game3-flappy.html           # Sky Carpet (endless + progress/MP hooks)
├── auth.html                   # Sign Up, Sign In, Email Verification, Password Reset
├── multiplayer.html            # Create/Join Room (6-char code), Public Rooms, Lobby, Countdown, Results
├── profile.html                # Player Profile, Stats, Per-Game Progress, Recent Matches
├── leaderboard.html            # Overall / Weekly / Monthly / Per-Game Leaderboards
├── assets/
│   ├── theme.css               # Shared Sands Arcade obsidian/sandstone/gold UI system
│   ├── config.example.js       # Template — copy to assets/config.js
│   ├── supabase-client.js      # Supabase JS v2 loader with clean offline fallback
│   ├── store.js                # Guest localStorage store + idempotent cloud migration
│   ├── api.js                  # Auth, profile, rooms, matches, leaderboard API wrapper
│   └── mp-bridge.js            # In-game multiplayer HUD & throttled progress/finish reporter
├── supabase/
│   ├── migrations/
│   │   └── 20261226000001_initial_schema.sql   # 9 tables, indexes, RLS, triggers, server-authoritative RPCs
│   └── seed.sql                # Default achievements catalog
├── .env.example                # Environment variable reference
└── .gitignore                  # Protects .env and assets/config.js
```

---

## Supabase Setup (Required for Live Online Features)

1. **Create a Supabase project** at https://supabase.com.
2. **Run the database migration:**
   - Open Supabase Dashboard → **SQL Editor**.
   - Paste and run `supabase/migrations/20261226000001_initial_schema.sql`.
   - Paste and run `supabase/seed.sql`.
3. **Enable Realtime** for multiplayer tables (Database → Replication / Publications → `supabase_realtime`):
   - `rooms`
   - `room_players`
   - `matches`
   - `match_results`
4. **Configure Auth URLs** (Authentication → URL Configuration):
   - Site URL: your local server URL (e.g. `http://localhost:5500`) or production domain.
   - Redirect URLs: include `/auth.html?verified=1` and `/auth.html?reset=1`.
5. **Create `assets/config.js`:**
   - Copy `assets/config.example.js` to `assets/config.js`.
   - Fill in `SUPABASE_URL` and `SUPABASE_ANON_KEY` (public anon key only — **never** put `service_role` in client code).

---

## Local Run Instructions

Serve the folder over HTTP (required for Supabase Auth redirects and module loading):

```bash
# Option A: Node
npx serve . -l 5500

# Option B: Python
python -m http.server 5500
```

Then open `http://localhost:5500/index.html`.

---

## Security & Server-Authoritative Design

- **Row Level Security (RLS)** enabled on all 9 tables.
- **No direct client writes** to `match_results.rank`, `match_results.is_winner`, `match_results.validated`, or `matches.winner_id`.
- **Trusted `SECURITY DEFINER` RPCs** handle:
  - `create_room` (unique 6-char code, host auto-joined)
  - `join_room_by_code` (prevents duplicate join, full room, mid-match join)
  - `update_room_settings` (host-only, locked after start)
  - `start_match` (requires ≥2 players, all ready, server-generated countdown)
  - `update_match_progress` (throttled heartbeat, no frame streaming)
  - `submit_match_completion` (server computes duration, validates target/levels, assigns rank & winner to first valid finisher)
  - `merge_guest_progress` (idempotent best-score/level union; never overwrites better cloud data)
  - `get_leaderboard` (`overall | weekly | monthly | game`)

---

## Deployment

Since the frontend is pure static HTML/CSS/JS, you can deploy directly to **Vercel**, **Netlify**, **Cloudflare Pages**, or **GitHub Pages**.
Generate `assets/config.js` at build time (or commit only public `anon` key if acceptable for your repo) and add your deployed URL to Supabase Auth Redirect URLs.

---

## Testing Status Report

### Verified Locally (this session)
- All 4 existing games preserved and remain playable in Guest Mode.
- All new pages (`auth.html`, `multiplayer.html`, `profile.html`, `leaderboard.html`) and shared modules (`assets/*.js`) pass JavaScript syntax validation.
- Safe offline fallback verified in code when `assets/config.js` is absent.

### Requires Live Supabase Project (pending your credentials)
- End-to-end Sign Up / Email Verification / Password Reset with two real accounts.
- Live guest-to-cloud migration across two separate browser sessions/devices.
- Realtime lobby sync, 3-2-1 countdown, race completion, disconnect/reconnect timeout, and global leaderboard updates.
- RLS negative testing (attempting unauthorized room/result mutations).

### Known Follow-Up Polish Items
- Per-game multiplayer target override in `assets/mp-bridge.js` (so Snake/Flappy read `challenge_config.targetScore` directly instead of URL param fallback).
- Disconnect heartbeat sweep (`last_seen_at` → `dnf` after `disconnect_timeout_sec`).
- In-page avatar upload to Supabase Storage bucket.

