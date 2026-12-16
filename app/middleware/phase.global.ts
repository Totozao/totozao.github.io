import type { GamePhase } from "~/stores/game.store";

const routeForPhase = (phase: GamePhase) => {
  if (phase === "setup") return "/";
  if (phase === "dealing") return "/players-choose";
  return "/game";
};

/** Keeps the URL in sync with the persisted game phase (safe on reload / back button). */
export default defineNuxtRouteMiddleware((to) => {
  const target = routeForPhase(useGameStore().phase);
  if (to.path !== target) return navigateTo(target, { replace: true });
});
