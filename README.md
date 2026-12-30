# Fleetline
A browser-based multiplayer naval board game with a procedural 3D ocean, cinematic shot replays, hidden fleets, and a console-style match interface.

## Features
- Two-player room codes and computer practice.
- Server-authoritative turn validation, seat tokens, optimistic revisions and idempotent shots.
- WebGL ships and water, keyboard/touch aiming, fullscreen, victory/defeat screens, and replay speed settings.
- Anonymous 30-day PvP leaderboard; practice and unfinished games do not count.

## Run locally
Requires Node.js 22.13+ and npm. Build uses Bash (Git Bash on Windows).

    npm ci
    npm test
    npm run build
    npm run dev

Open http://localhost:3000. The local SQLite database is in memory. The Worker deployment requires an HTTPS host with a D1 binding and the migration in drizzle/0000_rooms.sql.

## Architecture
- client/: UI, input, and 3D rendering
- worker/model.js: board and match rules
- worker/server.js: seats, rooms and leaderboard
- tests/: rule and multiplayer regression tests

## Status
v0.4 alpha. Public matchmaking, verified identities, and account-backed rankings are future improvements. Local QA routes are for development only.

Personal portfolio project directed and play-tested by Eric Varela, with AI-assisted implementation and review. Three.js is distributed under the MIT license. Original fictional visuals; no affiliation with Hasbro or Microsoft.