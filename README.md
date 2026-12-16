# МАФО — помощник ведущего Мафии

Nuxt 4 SPA (PWA), all state is kept in `localStorage`, so a game survives a page reload.

## Structure

- `app/game/roles.ts` — single source of truth for roles (name, team, colour, night action, prompts).
- `app/game/engine.ts` — pure game rules, no Vue: role dealing, night steps, dawn resolution, voting, win conditions.
- `app/stores/game.store.ts` — persisted game state machine: `setup → dealing → night ⇄ day → voting → gameOver`.
- `app/middleware/phase.global.ts` — keeps the URL in sync with the current phase.
- `app/pages`, `app/modules` — thin UI on top of the store.

## Rules implemented

- Night actions are collected and applied together at dawn: players killed during the night still act that night.
- Each kill attempt is one hit; one doctor heal cancels one hit (mafia + maniac on the same target still kills).
- Lucky guy survives the first hit of the game.
- Patrol starts acting from the night after the detective leaves the game.
- Sect recruits apply at dawn to survivors; total sectarians are limited by settings.
- Teams: town, mafia (mafia + don), sect, maniac. Town wins when no evil is left (or law wins a 1-on-1 showdown);
  an evil team wins when it is the only evil team alive and is at least as large as everyone else.
- Fortune wheel may save the kicked player during the first N days (0 disables it).

## Commands

```bash
npm install
npm run dev        # dev server
npm test           # unit tests (vitest)
npm run typecheck  # vue-tsc
npm run lint
npm run generate   # static build into .output/public (deployed to GitHub Pages)
```
