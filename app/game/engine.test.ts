import { describe, expect, it } from "vitest";
import {
  blockedHealTarget,
  buildNightSteps,
  checkWinner,
  dealRoles,
  normalizeConfig,
  resolveNight,
  rolesForManualGame,
  shuffle,
  tallyVotes,
  targetCountFor,
  type GameConfig,
  type NightAction,
  type Player,
} from "./engine";
import type { RoleId } from "./roles";

const p = (name: string, role: RoleId | null, alive = true): Player => ({ name, role, alive, luckUsed: false });
const kill = (role: RoleId, target: string): NightAction => ({ role, type: "kill", actor: role, targets: [target] });
const heal = (target: string): NightAction => ({ role: "doctor", type: "heal", actor: "doctor", targets: [target] });
const config = (overrides: Partial<GameConfig> = {}): GameConfig => ({
  disabledRoles: [],
  mafiaCount: 1,
  maxSectarians: 2,
  fortuneRounds: 2,
  maniacTargets: 1,
  ...overrides,
});
const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

describe("resolveNight", () => {
  const table = () => [p("A", "mafia"), p("B", "doctor"), p("C", "civilian"), p("D", "lucky-guy"), p("E", "maniac")];

  it("kills applied at dawn", () => {
    const out = resolveNight(table(), [kill("mafia", "C")]);
    expect(out.deaths).toEqual(["C"]);
    expect(out.players.find((x) => x.name === "C")!.alive).toBe(false);
  });

  it("heal cancels one hit and never adds extra life", () => {
    const out = resolveNight(table(), [kill("mafia", "C"), heal("C")]);
    expect(out.deaths).toEqual([]);
    expect(out.saved).toEqual(["C"]);
    const healedOnly = resolveNight(table(), [heal("B")]);
    expect(healedOnly.players).toEqual(table());
  });

  it("mafia + maniac on the same target beats a single heal", () => {
    const out = resolveNight(table(), [kill("mafia", "C"), kill("maniac", "C"), heal("C")]);
    expect(out.deaths).toEqual(["C"]);
    expect(out.saved).toEqual([]);
  });

  it("lucky guy survives the first hit only", () => {
    const first = resolveNight(table(), [kill("mafia", "D")]);
    expect(first.deaths).toEqual([]);
    expect(first.luckyUsed).toEqual(["D"]);
    const second = resolveNight(first.players, [kill("mafia", "D")]);
    expect(second.deaths).toEqual(["D"]);
  });

  it("healed lucky guy keeps the luck", () => {
    const out = resolveNight(table(), [kill("mafia", "D"), heal("D")]);
    expect(out.luckyUsed).toEqual([]);
    expect(out.players.find((x) => x.name === "D")!.luckUsed).toBe(false);
  });

  it("recruit applies only to survivors", () => {
    const recruit = (target: string): NightAction => ({
      role: "sectarian", type: "recruit", actor: "S", targets: [target], accepted: true,
    });
    const out = resolveNight(table(), [recruit("C"), recruit("B"), kill("mafia", "B")]);
    expect(out.recruited).toEqual(["C"]);
    expect(out.recruitedButDied).toEqual(["B"]);
    expect(out.players.find((x) => x.name === "C")!.role).toBe("sectarian");
    expect(out.players.find((x) => x.name === "B")!.role).toBe("doctor");
  });

  it("does not mutate input", () => {
    const players = table();
    resolveNight(players, [kill("mafia", "C")]);
    expect(players).toEqual(table());
  });
});

describe("buildNightSteps", () => {
  it("first manual night identifies intro roles before anyone acts", () => {
    const cfg = config();
    const players = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"].map((n) => p(n, null));
    const steps = buildNightSteps(players, rolesForManualGame(cfg), cfg, 0);
    expect(steps.map((s) => `${s.role}:${s.identifyCount}:${s.act}`)).toEqual([
      "detective:1:false",
      "patrol:1:false",
      "journalist:1:false",
      "lucky-guy:1:false",
      "maniac:1:false",
      "mafia:1:true",
      "don:1:true",
      "sectarian:1:true",
      "maniac:0:true",
      "detective:0:true",
      "doctor:1:true",
    ]);
  });

  it("disabling a role removes exactly that role", () => {
    const cfg = config({ disabledRoles: ["patrol", "doctor"] });
    const steps = buildNightSteps([p("x", null)], rolesForManualGame(cfg), cfg, 0);
    expect(steps.some((s) => s.role === "patrol" || s.role === "doctor")).toBe(false);
    expect(steps.some((s) => s.role === "detective" && s.act)).toBe(true);
  });

  it("patrol acts only once the detective is gone", () => {
    const roles: RoleId[] = ["mafia", "detective", "patrol"];
    const alive = buildNightSteps([p("A", "mafia"), p("B", "detective"), p("C", "patrol")], roles, config(), 1);
    expect(alive.some((s) => s.role === "patrol")).toBe(false);
    const dead = buildNightSteps([p("A", "mafia"), p("B", "detective", false), p("C", "patrol")], roles, config(), 1);
    expect(dead.some((s) => s.role === "patrol" && s.act)).toBe(true);
  });

  it("journalist acts from the second night", () => {
    const players = [p("A", "mafia"), p("B", "journalist")];
    const roles: RoleId[] = ["mafia", "journalist"];
    expect(buildNightSteps(players, roles, config(), 0).some((s) => s.role === "journalist")).toBe(false);
    expect(buildNightSteps(players, roles, config(), 1).some((s) => s.role === "journalist" && s.act)).toBe(true);
  });

  it("mafia step exists when only the don is in play", () => {
    const steps = buildNightSteps([p("A", "don"), p("B", "civilian")], ["don"], config({ mafiaCount: 0 }), 1);
    expect(steps.map((s) => s.role)).toEqual(["mafia", "don"]);
  });
});

describe("checkWinner", () => {
  it("town wins when no evil is alive", () => {
    expect(checkWinner([p("A", "mafia", false), p("B", "civilian")])?.team).toBe("town");
  });

  it("mafia wins at parity", () => {
    expect(checkWinner([p("A", "mafia"), p("B", "don"), p("C", "civilian"), p("D", "doctor")])?.team).toBe("mafia");
    expect(checkWinner([p("A", "mafia"), p("C", "civilian"), p("D", "doctor")])).toBeNull();
  });

  it("game continues while two evil teams are alive", () => {
    expect(checkWinner([p("A", "mafia"), p("B", "maniac"), p("C", "civilian")])).toBeNull();
  });

  it("law wins the 1v1 showdown", () => {
    expect(checkWinner([p("A", "maniac"), p("B", "detective")])?.team).toBe("town");
    expect(checkWinner([p("A", "maniac"), p("B", "civilian")])?.team).toBe("maniac");
  });

  it("draw when everybody is dead", () => {
    expect(checkWinner([p("A", "mafia", false)])?.team).toBe("draw");
  });
});

describe("tallyVotes", () => {
  it("handles none / tie / kick", () => {
    expect(tallyVotes({ A: 0, B: 0 })).toEqual({ kind: "none" });
    expect(tallyVotes({ A: 3, B: 3, C: 5 })).toEqual({ kind: "kick", target: "C" });
    expect(tallyVotes({ A: 2, B: 2, C: 1 })).toEqual({ kind: "tie", names: ["A", "B"] });
  });
});

describe("dealRoles", () => {
  const names = (n: number) => Array.from({ length: n }, (_, i) => `P${i}`);

  it("assigns every player and caps evil roles", () => {
    for (let n = 6; n <= 16; n++) {
      const dealt = dealRoles(names(n), config(), seeded(n));
      expect(dealt).toHaveLength(n);
      const evil = dealt.filter((x) => ["mafia", "don", "sectarian", "maniac"].includes(x.role!)).length;
      expect(evil).toBeLessThanOrEqual(Math.max(1, Math.floor(n / 3)));
      expect(evil * 2).toBeLessThan(n);
    }
  });

  it("honours the mafia count and disabled roles", () => {
    const dealt = dealRoles(names(10), config({ mafiaCount: 3, disabledRoles: ["maniac", "patrol"] }), seeded());
    expect(dealt.filter((x) => x.role === "mafia")).toHaveLength(3);
    expect(dealt.some((x) => x.role === "maniac" || x.role === "patrol")).toBe(false);
  });
});

describe("blockedHealTarget", () => {
  it("returns last night's heal target only", () => {
    expect(blockedHealTarget(undefined)).toBeNull();
    expect(blockedHealTarget([kill("mafia", "A")])).toBeNull();
    expect(blockedHealTarget([{ role: "doctor", type: "skip", actor: "d", targets: [] }])).toBeNull();
    expect(blockedHealTarget([kill("mafia", "A"), heal("B")])).toBe("B");
  });
});

describe("targetCountFor", () => {
  it("maniac picks 1 or 2 targets depending on settings", () => {
    expect(targetCountFor("maniac", { maniacTargets: 1 })).toBe(1);
    expect(targetCountFor("maniac", { maniacTargets: 2 })).toBe(2);
    expect(targetCountFor("maniac", { maniacTargets: undefined as never })).toBe(1);
    expect(targetCountFor("mafia", { maniacTargets: 2 })).toBe(1);
    expect(targetCountFor("journalist", { maniacTargets: 1 })).toBe(2);
  });
});

describe("helpers", () => {
  it("shuffle keeps all items", () => {
    expect(shuffle([1, 2, 3, 4, 5], seeded()).sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it("normalizeConfig accepts 0 fortune rounds and fixes garbage input", () => {
    const cfg = normalizeConfig({ disabledRoles: [], mafiaCount: "2" as never, maxSectarians: -1, fortuneRounds: 0, maniacTargets: 5 });
    expect(cfg).toEqual({ disabledRoles: [], mafiaCount: 2, maxSectarians: 0, fortuneRounds: 0, maniacTargets: 2 });
    // Settings saved before the option existed fall back to one target.
    expect(normalizeConfig({ disabledRoles: [], mafiaCount: 1, maxSectarians: 2, fortuneRounds: 2 } as unknown as GameConfig).maniacTargets).toBe(1);
  });
});
