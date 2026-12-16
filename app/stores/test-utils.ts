import { computed, ref } from "vue";
import { createPinia, defineStore, setActivePinia } from "pinia";
import { vi } from "vitest";
import type { RoleId } from "~/game/roles";
import type { GameConfig } from "~/game/engine";

// The store relies on Nuxt auto-imports; provide them as globals for tests.
vi.stubGlobal("ref", ref);
vi.stubGlobal("computed", computed);
vi.stubGlobal("defineStore", defineStore);
vi.stubGlobal("piniaPluginPersistedstate", { localStorage: () => undefined });

export const loadStore = async () => (await import("./game.store")).useGameStore;
export type GameStore = ReturnType<Awaited<ReturnType<typeof loadStore>>>;

export const freshPinia = () => {
  const pinia = createPinia();
  setActivePinia(pinia);
  return pinia;
};

/** Deterministic Math.random replacement (Park–Miller). */
export const seededRandom = (seed: number) => {
  let s = seed % 2147483647 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
};

/** Starts a dealt game with a fixed table: `{ name: role }`. */
export const startTable = (game: GameStore, table: Record<string, RoleId>, config: Partial<GameConfig> = {}) => {
  Object.assign(game.config, { fortuneRounds: 0, ...config });
  const names = Object.keys(table);
  names.forEach((name) => game.addPlayer(name));
  game.startDealtGame();
  game.players = names.map((name) => ({ name, role: table[name]!, alive: true, luckUsed: false }));
  game.rolesInGame = [...new Set(Object.values(table))].filter((r) => r !== "civilian");
  game.sectariansCreated = Object.values(table).filter((r) => r === "sectarian").length;
  game.finishDealing();
};

/**
 * Plays the current night: each role uses the targets from `plan`
 * (missing role = skip). The maniac's fortune wheel is resolved automatically.
 */
export const playNight = (game: GameStore, plan: Partial<Record<RoleId, string[]>> = {}) => {
  const order: RoleId[] = [];
  const startNight = game.night;
  while (game.phase === "night" && game.night === startNight && game.currentStep) {
    const step = game.currentStep;
    order.push(step.role);
    game.submitStep({ targets: step.act ? (plan[step.role] ?? []) : [] });
    if (game.nightWheel) game.finishNightWheel();
  }
  return order;
};

/** Day: `target` gets every vote (or nobody is voted out when `null`). */
export const playDay = (game: GameStore, target: string | null) => {
  game.startVoting();
  if (target) {
    while (game.votesLeft > 0) game.changeVote(target, 1);
    return game.finishVoting();
  }
  game.skipVoting();
  return { kind: "none" as const };
};

export const alive = (game: GameStore) => game.alivePlayers.map((p) => p.name);
export const roleOf = (game: GameStore, name: string) => game.players.find((p) => p.name === name)?.role;
