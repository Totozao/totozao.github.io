import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { checkWinner, targetCountFor, type GameConfig } from "~/game/engine";
import { ROLES, isEvil, type RoleId } from "~/game/roles";
import {
  alive,
  freshPinia,
  loadStore,
  playDay,
  playNight,
  roleOf,
  seededRandom,
  startTable,
  type GameStore,
} from "./test-utils";

let useGameStore: Awaited<ReturnType<typeof loadStore>>;
beforeAll(async () => {
  useGameStore = await loadStore();
});
beforeEach(() => {
  freshPinia();
});

// ---------------------------------------------------------------------------
// Full scripted games
// ---------------------------------------------------------------------------

describe("scripted games", () => {
  const classic = { Аня: "mafia", Борис: "don", Вика: "detective", Гена: "doctor", Даша: "civilian", Егор: "civilian" } as const;

  it("mafia reaches parity and wins", () => {
    const game = useGameStore();
    startTable(game, classic);
    expect(playNight(game, { mafia: ["Вика"], don: ["Вика"], detective: ["Аня"], doctor: ["Даша"] })).toEqual([
      "mafia", "don", "detective", "doctor",
    ]);
    expect(game.lastLog?.deaths).toEqual(["Вика"]);
    expect(game.phase).toBe("day");

    playDay(game, "Егор");
    expect(game.phase).toBe("gameOver");
    expect(game.winner?.team).toBe("mafia");
  });

  it("town votes out the mafia, the don carries on alone, then town wins", () => {
    const game = useGameStore();
    startTable(game, classic);
    playNight(game, { mafia: ["Даша"], doctor: ["Даша"] });
    expect(game.lastLog?.deaths).toEqual([]);
    expect(game.lastLog?.saved).toEqual(["Даша"]);

    playDay(game, "Аня");
    expect(game.phase).toBe("night");
    playNight(game, { mafia: ["Егор"], doctor: ["Егор"] });
    const kill = game.lastLog?.actions.find((a) => a.role === "mafia");
    expect(kill?.actor).toBe("Борис"); // the don makes the mafia kill
    expect(game.lastLog?.deaths).toEqual([]);

    playDay(game, "Борис");
    expect(game.winner?.team).toBe("town");
  });

  it("maniac kills every night and wins 1-on-1 against a civilian", () => {
    const game = useGameStore();
    startTable(game, { Аня: "maniac", Борис: "civilian", Вика: "civilian", Гена: "civilian", Даша: "civilian", Егор: "civilian" });
    for (const victim of ["Борис", "Вика", "Гена"]) {
      playNight(game, { maniac: [victim] });
      expect(game.phase).toBe("day");
      playDay(game, null);
    }
    playNight(game, { maniac: ["Даша"] });
    expect(alive(game)).toEqual(["Аня", "Егор"]);
    expect(game.winner?.team).toBe("maniac");
  });

  it("sect grows by recruiting and wins at parity", () => {
    const game = useGameStore();
    startTable(game, { Аня: "sectarian", Борис: "civilian", Вика: "civilian", Гена: "civilian", Даша: "civilian", Егор: "civilian" }, { maxSectarians: 4 });
    playNight(game, { sectarian: ["Борис"] });
    expect(roleOf(game, "Борис")).toBe("sectarian");
    playDay(game, null);
    // both sectarians act as one step; the actor label lists them
    playNight(game, { sectarian: ["Вика"] });
    expect(game.lastLog?.actions[0]?.actor).toBe("Аня, Борис");
    expect(game.winner?.team).toBe("sect");
  });

  it("lucky guy survives the first hit and dies on the second", () => {
    const game = useGameStore();
    startTable(game, { Аня: "mafia", Борис: "lucky-guy", Вика: "civilian", Гена: "civilian", Даша: "civilian", Егор: "civilian", Женя: "civilian" });
    playNight(game, { mafia: ["Борис"] });
    expect(game.lastLog).toMatchObject({ deaths: [], luckyUsed: ["Борис"] });
    playDay(game, null);
    playNight(game, { mafia: ["Борис"] });
    expect(game.lastLog?.deaths).toEqual(["Борис"]);
  });

  it("law wins the final showdown", () => {
    const game = useGameStore();
    startTable(game, { Аня: "maniac", Борис: "detective", Вика: "civilian", Гена: "civilian", Даша: "civilian", Егор: "civilian" });
    for (const victim of ["Вика", "Гена", "Даша"]) {
      playNight(game, { maniac: [victim], detective: ["Аня"] });
      expect(game.winner).toBeNull();
      if (victim !== "Даша") playDay(game, null);
    }
    playDay(game, "Егор");
    expect(game.winner?.team).toBe("town");
    expect(game.winner?.message).toContain("шоудаун");
  });

  it("two evil teams never win together; mutual kill ends in a draw", () => {
    const game = useGameStore();
    startTable(game, { Аня: "mafia", Борис: "maniac", Вика: "civilian", Гена: "civilian", Даша: "civilian", Егор: "civilian" });
    playNight(game, { mafia: ["Вика"], maniac: ["Гена"] });
    playDay(game, "Даша");
    playNight(game, { mafia: ["Егор"], maniac: ["Егор"] });
    expect(alive(game)).toEqual(["Аня", "Борис"]);
    expect(game.winner).toBeNull(); // mafia vs maniac: nobody has won yet
    playDay(game, null);
    playNight(game, { mafia: ["Борис"], maniac: ["Аня"] });
    expect(game.winner?.team).toBe("draw");
  });

  describe("patrol replaces the detective", () => {
    const table = { Аня: "sectarian", Борис: "detective", Вика: "patrol", Гена: "mafia", Даша: "civilian", Егор: "civilian", Женя: "civilian", Зоя: "doctor" } as const;

    it("detective recruited by the sect → patrol acts the same night", () => {
      const game = useGameStore();
      startTable(game, table, { maxSectarians: 3 });
      expect(game.steps.map((s) => s.role)).toEqual(["mafia", "sectarian", "detective", "doctor"]);
      const order = playNight(game, { mafia: ["Даша"], sectarian: ["Борис"], patrol: ["Борис"], doctor: ["Егор"] });
      expect(order).toEqual(["mafia", "sectarian", "detective", "patrol", "doctor"]);
      const actions = game.lastLog!.actions;
      expect(actions.find((a) => a.role === "detective")?.type).toBe("skip"); // recruited → skips
      // Борис was recruited earlier tonight, so the patrol already sees a sectarian.
      expect(actions.find((a) => a.role === "patrol")).toMatchObject({ targets: ["Борис"], result: "мафия/сектант/маньяк" });
      expect(roleOf(game, "Борис")).toBe("sectarian");

      playDay(game, null);
      expect(game.steps.filter((s) => s.role === "patrol")).toHaveLength(1);
    });

    it("rejected recruit (limit reached) → detective keeps acting, no patrol", () => {
      const game = useGameStore();
      startTable(game, table, { maxSectarians: 1 });
      expect(playNight(game, { sectarian: ["Борис"], detective: ["Гена"] })).toEqual(["mafia", "sectarian", "detective", "doctor"]);
    });

    it("detective killed at night → patrol from the next night", () => {
      const game = useGameStore();
      startTable(game, table);
      expect(playNight(game, { mafia: ["Борис"], detective: ["Гена"] })).toEqual(["mafia", "sectarian", "detective", "doctor"]);
      expect(game.lastLog?.deaths).toEqual(["Борис"]);
      playDay(game, null);
      expect(game.steps.map((s) => s.role)).toEqual(["mafia", "sectarian", "detective", "patrol", "doctor"]);
    });

    it("detective voted out → patrol from the next night", () => {
      const game = useGameStore();
      startTable(game, table);
      playNight(game);
      playDay(game, "Борис");
      expect(game.steps.map((s) => s.role)).toContain("patrol");
    });

    it("first night: no detective at the table → patrol acts that night", () => {
      const game = useGameStore();
      ["Аня", "Борис", "Вика", "Гена", "Даша", "Егор", "Женя"].forEach((n) => game.addPlayer(n));
      Object.assign(game.config, { disabledRoles: ["journalist", "lucky-guy", "sectarian", "maniac", "don", "doctor"], fortuneRounds: 0 });
      game.startManualGame();
      expect(game.steps.map((s) => s.role)).toEqual(["detective", "patrol", "mafia", "detective"]);
      game.dropCurrentRole(); // no detective
      expect(game.steps.map((s) => s.role)).toEqual(["detective", "patrol", "mafia", "patrol"]);
      game.submitStep({ identified: ["Аня"] });
      game.submitStep({ identified: ["Борис"], targets: ["Вика"] });
      expect(game.submitStep({ targets: ["Борис"] })?.message).toContain("мафия");
      expect(game.phase).toBe("day");
    });
  });

  it("journalist and detective see players recruited earlier tonight as sectarians", () => {
    const game = useGameStore();
    startTable(game, { Аня: "sectarian", Борис: "detective", Вика: "journalist", Гена: "mafia", Даша: "civilian", Егор: "civilian", Женя: "civilian" }, { maxSectarians: 3 });
    playNight(game); // journalist doesn't act on the first night
    playDay(game, null);
    playNight(game, { sectarian: ["Даша"], detective: ["Даша"], journalist: ["Аня", "Даша"] });
    const actions = game.lastLog!.actions;
    expect(actions.find((a) => a.role === "detective")?.result).toBe("мафия/сектант/маньяк");
    expect(actions.find((a) => a.role === "journalist")?.result).toBe("одна команда");
  });

  it("doctor: one heal vs two hits; heal + lucky guy vs two hits", () => {
    const game = useGameStore();
    startTable(game, { Аня: "mafia", Борис: "maniac", Вика: "doctor", Гена: "lucky-guy", Даша: "civilian", Егор: "civilian", Женя: "civilian", Зоя: "civilian" });
    playNight(game, { mafia: ["Даша"], maniac: ["Даша"], doctor: ["Даша"] });
    expect(game.lastLog?.deaths).toEqual(["Даша"]);
    playDay(game, null);
    playNight(game, { mafia: ["Гена"], maniac: ["Гена"], doctor: ["Гена"] });
    expect(game.lastLog).toMatchObject({ deaths: [], luckyUsed: ["Гена"] });
  });

  it("tie vote and fortune wheel both keep everyone alive", () => {
    const game = useGameStore();
    startTable(game, classic, { fortuneRounds: 1 });
    playNight(game);
    game.startVoting();
    game.changeVote("Даша", 1);
    game.changeVote("Егор", 1);
    expect(game.finishVoting()).toEqual({ kind: "tie" });
    expect(alive(game)).toHaveLength(6);

    playNight(game); // night 2 → day 2: fortune only on day 1, so a kick is final
    expect(playDay(game, "Егор")).toEqual({ kind: "kicked", target: "Егор" });
  });
});

// ---------------------------------------------------------------------------
// Manual (host identifies roles) first night edge cases
// ---------------------------------------------------------------------------

describe("manual first night", () => {
  const manual = (disabled: RoleId[], config: Partial<GameConfig> = {}) => {
    const game = useGameStore();
    ["Аня", "Борис", "Вика", "Гена", "Даша", "Егор", "Женя"].forEach((n) => game.addPlayer(n));
    Object.assign(game.config, { disabledRoles: disabled, fortuneRounds: 0, ...config });
    game.startManualGame();
    return game;
  };

  it("no plain mafia at the table: the don still makes the kill", () => {
    const game = manual(["patrol", "journalist", "lucky-guy", "sectarian", "maniac"]);
    expect(game.steps.map((s) => s.role)).toEqual(["detective", "mafia", "don", "detective", "doctor"]);
    game.submitStep({ identified: ["Аня"] });
    game.dropCurrentRole(); // nobody is plain mafia
    expect(game.currentStep).toEqual({ role: "mafia", identifyCount: 0, act: true });
    game.submitStep({ targets: ["Вика"] });
    expect(game.submitStep({ identified: ["Борис"], targets: ["Аня"] })?.message).toContain("закон");
    game.submitStep({ targets: ["Борис"] });
    game.submitStep({ identified: ["Гена"], targets: ["Даша"] });

    expect(game.lastLog?.deaths).toEqual(["Вика"]);
    expect(game.rolesInGame).not.toContain("mafia");
    playDay(game, null);
    expect(game.steps[0]?.role).toBe("mafia");
    expect(game.currentActors.map((p) => p.name)).toEqual(["Борис"]);
  });

  it("dropping the maniac at the intro removes his kill step too", () => {
    const game = manual(["patrol", "journalist", "lucky-guy", "sectarian", "don", "doctor"]);
    expect(game.steps.map((s) => s.role)).toEqual(["detective", "maniac", "mafia", "maniac", "detective"]);
    game.submitStep({ identified: ["Аня"] });
    game.dropCurrentRole();
    expect(game.steps.map((s) => s.role)).toEqual(["detective", "maniac", "mafia", "detective"]);
    game.submitStep({ identified: ["Борис"], targets: ["Вика"] });
    game.submitStep({ targets: ["Борис"] });
    expect(game.phase).toBe("day");
    expect(game.rolesInGame).toEqual(["mafia", "detective"]);
  });

  it("everyone unidentified becomes a civilian at dawn", () => {
    const game = manual(["patrol", "journalist", "lucky-guy", "sectarian", "don", "maniac", "doctor", "detective"]);
    game.submitStep({ identified: ["Аня"], targets: ["Борис"] });
    expect(game.players.filter((p) => p.role === "civilian")).toHaveLength(6);
  });

  it("refuses to start without any evil role", () => {
    const evilOff: RoleId[] = ["mafia", "don", "sectarian", "maniac"];
    const game = manual([]);
    game.newGame();
    game.config.disabledRoles = evilOff;
    expect(() => game.startManualGame()).toThrow(/отрицательную/);
    expect(() => game.startDealtGame()).toThrow(/отрицательную/);
    expect(game.phase).toBe("setup");
  });
});

// ---------------------------------------------------------------------------
// Reload safety: state survives a JSON round-trip (what localStorage does)
// ---------------------------------------------------------------------------

describe("reload", () => {
  it("continues a night from a JSON snapshot", () => {
    const game = useGameStore();
    startTable(game, { Аня: "mafia", Борис: "maniac", Вика: "doctor", Гена: "civilian", Даша: "civilian", Егор: "civilian", Женя: "civilian" }, { maniacTargets: 2 });
    game.submitStep({ targets: ["Гена"] });
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    game.submitStep({ targets: ["Даша", "Егор"] }); // wheel → Даша
    random.mockRestore();
    const snapshot = JSON.parse(JSON.stringify(game.$state));

    freshPinia();
    const restored = useGameStore();
    restored.$patch(snapshot);
    expect(restored.nightWheel?.chosen).toBe("Даша");
    expect(() => restored.submitStep({})).toThrow(/Колеса/);
    restored.finishNightWheel();
    restored.submitStep({ targets: ["Гена"] });
    expect(restored.phase).toBe("day");
    expect(restored.lastLog?.deaths).toEqual(["Даша"]);
  });
});

// ---------------------------------------------------------------------------
// Randomized games: invariants must hold whatever the host clicks
// ---------------------------------------------------------------------------

describe("randomized games", () => {
  const NAMES = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N"];
  const toggleable = Object.values(ROLES).filter((r) => r.toggleable).map((r) => r.id);

  const pick = <T>(rng: () => number, list: readonly T[]) => list[Math.floor(rng() * list.length)];
  const sample = <T>(rng: () => number, list: readonly T[], n: number) => {
    const copy = [...list];
    const out: T[] = [];
    while (out.length < n && copy.length) out.push(copy.splice(Math.floor(rng() * copy.length), 1)[0]!);
    return out;
  };

  const playRandomStep = (game: GameStore, rng: () => number) => {
    const step = game.currentStep!;
    const unassigned = game.alivePlayers.filter((p) => p.role === null).map((p) => p.name);
    if (step.identifyCount > 0 && (unassigned.length < step.identifyCount || rng() < 0.1)) {
      game.dropCurrentRole();
      return;
    }
    const identified = sample(rng, unassigned, step.identifyCount);
    const holders = [...game.currentHolders.map((p) => p.name), ...identified];
    const recruitedAll = holders.length > 0 && holders.every((n) => game.recruitedTonight.includes(n));
    const actors = new Set([...game.currentActors.map((p) => p.name), ...identified]);
    const options = game.alivePlayers
      .map((p) => p.name)
      .filter((n) => !actors.has(n) && !(step.role === "doctor" && n === game.doctorBlockedTarget));
    const count = targetCountFor(step.role, game.config);
    const targets = step.act && !recruitedAll && rng() > 0.15 && options.length >= count ? sample(rng, options, count) : [];
    game.submitStep({ identified, targets });
    if (game.nightWheel) game.finishNightWheel();
  };

  const playRandomGame = (seed: number) => {
    const rng = seededRandom(seed);
    vi.spyOn(Math, "random").mockImplementation(seededRandom(seed * 7919));
    freshPinia();
    const game = useGameStore();

    const size = 6 + Math.floor(rng() * 9);
    NAMES.slice(0, size).forEach((n) => game.addPlayer(n));
    Object.assign(game.config, {
      mafiaCount: Math.floor(rng() * 3),
      maxSectarians: Math.floor(rng() * 4),
      fortuneRounds: Math.floor(rng() * 3),
      maniacTargets: 1 + Math.floor(rng() * 2),
      disabledRoles: toggleable.filter(() => rng() < 0.25),
    } satisfies Partial<GameConfig>);

    try {
      if (rng() < 0.5) game.startManualGame();
      else {
        game.startDealtGame();
        game.finishDealing();
      }
    } catch {
      // Invalid random settings are rejected up front — that's fine.
      expect(game.phase).toBe("setup");
      return "rejected";
    }

    const initialSectarians = game.players.filter((p) => p.role === "sectarian").length;
    const maxSect = Math.max(game.config.maxSectarians, initialSectarians);
    const dead = new Set<string>();

    for (let guard = 0; guard < 400 && game.phase !== "gameOver"; guard++) {
      if (game.phase === "night") {
        if (game.currentStep) playRandomStep(game, rng);
        else game.finishNight();
      } else if (game.phase === "day") {
        // invariants at every dawn
        expect(game.players.every((p) => p.role !== null)).toBe(true);
        expect(checkWinner(game.players)).toBeNull();
        expect(game.logs.map((l) => l.night)).toEqual(game.logs.map((_, i) => i));
        game.startVoting();
      } else if (game.phase === "voting") {
        const names = alive(game);
        const votes = Math.floor(rng() * (names.length + 1));
        for (let i = 0; i < votes; i++) game.changeVote(pick(rng, names)!, 1);
        expect(game.totalVotes).toBeLessThanOrEqual(names.length);
        expect(game.changeVote(names[0]!, 1)).toBe(game.totalVotes <= names.length && votes < names.length);
        if (game.finishVoting().kind === "wheel") game.applyWheel();
      }

      for (const p of game.players) {
        if (dead.has(p.name)) expect(p.alive).toBe(false); // nobody comes back
        if (!p.alive) dead.add(p.name);
      }
      expect(game.sectariansCreated).toBeLessThanOrEqual(maxSect);
    }

    if (game.phase === "gameOver") {
      expect(game.winner).not.toBeNull();
      expect(checkWinner(game.players)).toEqual(game.winner);
      if (game.winner!.team !== "town" && game.winner!.team !== "draw") {
        expect(game.alivePlayers.some((p) => isEvil(p.role))).toBe(true);
      }
    }
    return game.phase;
  };

  it("500 random games never throw and keep all invariants", () => {
    const results: Record<string, number> = {};
    for (let seed = 1; seed <= 500; seed++) {
      try {
        const result = playRandomGame(seed);
        results[result] = (results[result] ?? 0) + 1;
      } catch (error) {
        throw new Error(`seed ${seed}: ${(error as Error).message}`, { cause: error });
      } finally {
        vi.restoreAllMocks();
      }
    }
    // Most games must actually finish.
    expect(results.gameOver ?? 0).toBeGreaterThan(300);
  });
});
