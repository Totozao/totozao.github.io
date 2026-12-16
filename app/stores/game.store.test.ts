import { computed, ref } from "vue";
import { createPinia, defineStore, setActivePinia } from "pinia";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// The store relies on Nuxt auto-imports; provide them as globals.
vi.stubGlobal("ref", ref);
vi.stubGlobal("computed", computed);
vi.stubGlobal("defineStore", defineStore);
vi.stubGlobal("piniaPluginPersistedstate", { localStorage: () => undefined });

let useGameStore: typeof import("./game.store").useGameStore;
beforeAll(async () => {
  ({ useGameStore } = await import("./game.store"));
});

const NAMES = ["Аня", "Борис", "Вика", "Гена", "Даша", "Егор", "Женя", "Зоя", "Игорь", "Катя"];

const setup = () => {
  const game = useGameStore();
  NAMES.forEach((n) => game.addPlayer(n));
  return game;
};

const roleOf = (game: ReturnType<typeof useGameStore>, name: string) => game.players.find((p) => p.name === name)?.role;
const aliveOf = (game: ReturnType<typeof useGameStore>, name: string) => game.players.find((p) => p.name === name)?.alive;

beforeEach(() => setActivePinia(createPinia()));

describe("setup", () => {
  it("validates player names", () => {
    const game = useGameStore();
    expect(game.addPlayer("  Аня   Петрова ")).toBe("Аня Петрова");
    expect(() => game.addPlayer("аня петрова")).toThrow();
    expect(() => game.addPlayer("   ")).toThrow();
  });

  it("refuses to start with too few players or too many mafia", () => {
    const game = useGameStore();
    ["a", "b", "c"].forEach((n) => game.addPlayer(n));
    expect(() => game.startManualGame()).toThrow();
    ["d", "e", "f"].forEach((n) => game.addPlayer(n));
    game.config.mafiaCount = 3;
    expect(() => game.startManualGame()).toThrow();
  });
});

describe("manual game: first night", () => {
  it("identifies roles, resolves at dawn, then plays a day", () => {
    const game = setup();
    game.config.disabledRoles = ["patrol", "journalist", "lucky-guy", "sectarian"];
    game.startManualGame();
    expect(game.phase).toBe("night");
    expect(game.steps.map((s) => s.role)).toEqual(["detective", "maniac", "mafia", "don", "maniac", "detective", "doctor"]);

    game.submitStep({ identified: ["Аня"] }); // detective intro
    game.submitStep({ identified: ["Борис"] }); // maniac intro
    expect(() => game.submitStep({ identified: ["Аня"], targets: ["Вика"] })).toThrow(); // Аня already has a role
    game.submitStep({ identified: ["Вика"], targets: ["Гена"] }); // mafia kills Гена
    const donFeedback = game.submitStep({ identified: ["Даша"], targets: ["Аня"] });
    expect(donFeedback?.message).toContain("закон");
    game.submitStep({ targets: ["Аня"] }); // maniac kills detective
    expect(aliveOf(game, "Аня")).toBe(true); // nobody dies before dawn
    const check = game.submitStep({ targets: ["Борис"] }); // detective still acts this night
    expect(check?.tone).toBe("error");
    game.submitStep({ identified: ["Егор"], targets: ["Гена"] }); // doctor saves Гена

    expect(game.phase).toBe("day");
    expect(aliveOf(game, "Гена")).toBe(true);
    expect(aliveOf(game, "Аня")).toBe(false);
    expect(game.lastLog?.deaths).toEqual(["Аня"]);
    expect(game.players.find((p) => p.name === "Гена")).toMatchObject({ alive: true, role: "civilian" });
    expect(game.players.every((p) => p.role !== null)).toBe(true);
  });

  it("dropping a missing role removes it from later nights", () => {
    const game = setup();
    game.config.disabledRoles = ["patrol", "journalist", "lucky-guy", "sectarian", "maniac", "don"];
    game.startManualGame();
    game.submitStep({ identified: ["Аня"] }); // detective intro
    game.submitStep({ identified: ["Вика"], targets: ["Гена"] }); // mafia
    game.submitStep({ targets: ["Вика"] }); // detective
    game.dropCurrentRole(); // doctor not present
    expect(game.rolesInGame).toEqual(["mafia", "detective"]);
  });
});

describe("dealt game", () => {
  const dealt = () => {
    const game = setup();
    game.startDealtGame();
    expect(game.phase).toBe("dealing");
    // Make the table deterministic for the assertions below.
    const roles = ["mafia", "don", "maniac", "detective", "doctor", "patrol", "lucky-guy", "civilian", "civilian", "civilian"] as const;
    game.players = NAMES.map((name, i) => ({ name, role: roles[i]!, alive: true, luckUsed: false }));
    game.rolesInGame = ["mafia", "don", "maniac", "detective", "doctor", "patrol", "lucky-guy"];
    game.finishDealing();
    return game;
  };

  it("patrol does not join mid-night when the detective is shot", () => {
    const game = dealt();
    expect(game.steps.map((s) => s.role)).toEqual(["mafia", "don", "maniac", "detective", "doctor"]);
    game.submitStep({ targets: ["Гена"] }); // mafia shoots detective
    game.submitStep({ targets: ["Катя"] }); // don
    game.submitStep({ targets: ["Зоя"] }); // maniac
    game.submitStep({ targets: ["Аня"] }); // detective
    game.submitStep({ targets: ["Гена"] }); // doctor saves detective
    expect(game.phase).toBe("day");
    expect(game.lastLog?.deaths).toEqual(["Зоя"]);
    expect(game.lastLog?.actions).toHaveLength(5);
  });

  it("voting with fortune wheel, then patrol takes over", () => {
    const game = dealt();
    game.finishNight(); // nothing happens
    game.startVoting();
    game.changeVote("Гена", 1);
    game.changeVote("Гена", 1);
    game.changeVote("Аня", 1);
    game.changeVote("Аня", -1);
    expect(game.votes).toMatchObject({ Гена: 2, Аня: 0 });

    const result = game.finishVoting();
    expect(result.kind).toBe("wheel"); // day 1 <= 2 fortune rounds
    game.changeVote("Гена", 1); // locked while wheel spins
    expect(game.votes["Гена"]).toBe(2);
    game.wheel = { target: "Гена", chosen: "Зоя" };
    expect(game.applyWheel()).toMatchObject({ saved: false });
    expect(aliveOf(game, "Гена")).toBe(false);
    expect(game.phase).toBe("night");
    expect(game.night).toBe(1);
    expect(game.steps.some((s) => s.role === "patrol" && s.act)).toBe(true);
  });

  it("total votes can't exceed the number of alive players", () => {
    const game = dealt();
    game.finishNight();
    game.startVoting();
    expect(game.alivePlayers).toHaveLength(10);
    for (let i = 0; i < 10; i++) expect(game.changeVote("Зоя", 1)).toBe(true);
    expect(game.changeVote("Аня", 1)).toBe(false);
    expect(game.totalVotes).toBe(10);
    expect(game.votesLeft).toBe(0);
    expect(game.changeVote("Зоя", -1)).toBe(true);
    expect(game.changeVote("Аня", 1)).toBe(true);
    expect(game.changeVote("Борис", -1)).toBe(false); // can't go below zero
    expect(game.votes).toMatchObject({ Зоя: 9, Аня: 1, Борис: 0 });
  });

  it("doctor can't heal the same player two nights in a row", () => {
    const game = dealt();
    const nextNight = () => {
      game.startVoting();
      game.skipVoting();
    };
    const playDoctorNight = (healTarget?: string) => {
      while (game.currentStep?.role !== "doctor") game.submitStep({});
      return game.submitStep({ targets: healTarget ? [healTarget] : [] });
    };

    playDoctorNight("Аня"); // night 1: Аня
    nextNight();
    expect(game.doctorBlockedTarget).toBe("Аня");
    while (game.currentStep?.role !== "doctor") game.submitStep({});
    expect(() => game.submitStep({ targets: ["Аня"] })).toThrow(/две ночи подряд/);
    game.submitStep({ targets: ["Борис"] }); // night 2: Борис
    nextNight();
    expect(game.doctorBlockedTarget).toBe("Борис");
    playDoctorNight("Аня"); // night 3: Аня again is fine
    nextNight();
    playDoctorNight(); // night 4: skip
    nextNight();
    expect(game.doctorBlockedTarget).toBeNull(); // night 5: anyone, incl. Аня
    playDoctorNight("Аня");
    expect(game.lastLog?.actions.some((a) => a.type === "heal" && a.targets[0] === "Аня")).toBe(true);
  });

  it("maniac with two targets: fortune wheel picks one victim", () => {
    const game = setup();
    game.config.maniacTargets = 2;
    game.startDealtGame();
    // dealt() replaces players; reuse its deterministic table
    const roles = ["mafia", "don", "maniac", "detective", "doctor", "patrol", "lucky-guy", "civilian", "civilian", "civilian"] as const;
    game.players = NAMES.map((name, i) => ({ name, role: roles[i]!, alive: true, luckUsed: false }));
    game.rolesInGame = ["mafia", "don", "maniac", "detective", "doctor", "patrol", "lucky-guy"];
    game.finishDealing();

    game.submitStep({ targets: [] }); // mafia skips
    game.submitStep({ targets: [] }); // don skips
    expect(game.currentStep?.role).toBe("maniac");
    expect(() => game.submitStep({ targets: ["Зоя"] })).toThrow(/целей: 2/);

    const random = vi.spyOn(Math, "random").mockReturnValue(0.99); // picks the 2nd candidate
    game.submitStep({ targets: ["Зоя", "Катя"] });
    random.mockRestore();

    expect(game.nightWheel).toEqual({ candidates: ["Зоя", "Катя"], chosen: "Катя" });
    expect(game.currentStep?.role).toBe("maniac"); // waits for the wheel
    expect(() => game.submitStep({ targets: [] })).toThrow(/Колеса/);

    expect(game.finishNightWheel()).toBe("Катя");
    expect(game.nightWheel).toBeNull();
    expect(game.currentStep?.role).toBe("detective");

    game.finishNight();
    expect(game.lastLog?.deaths).toEqual(["Катя"]);
    expect(aliveOf(game, "Зоя")).toBe(true);
    const maniacAction = game.lastLog?.actions.find((a) => a.role === "maniac");
    expect(maniacAction).toMatchObject({ type: "kill", targets: ["Катя"], candidates: ["Зоя", "Катя"] });
  });

  it("maniac with one target needs no wheel", () => {
    const game = dealt();
    game.submitStep({ targets: [] });
    game.submitStep({ targets: [] });
    game.submitStep({ targets: ["Зоя"] });
    expect(game.nightWheel).toBeNull();
    expect(game.currentStep?.role).toBe("detective");
  });

  it("fortune wheel can be disabled with 0 rounds", () => {
    const game = dealt();
    game.config.fortuneRounds = 0;
    game.finishNight();
    game.startVoting();
    game.changeVote("Зоя", 1);
    expect(game.finishVoting()).toEqual({ kind: "kicked", target: "Зоя" });
  });

  it("recruit respects the sect limit and applies at dawn", () => {
    const game = setup();
    game.config.maxSectarians = 2;
    game.startDealtGame();
    game.players = NAMES.map((name, i) => ({
      name,
      role: i === 0 ? "sectarian" : i === 1 ? "mafia" : "civilian",
      alive: true,
      luckUsed: false,
    }));
    game.rolesInGame = ["sectarian", "mafia"];
    game.sectariansCreated = 1;
    game.finishDealing();

    game.submitStep({ targets: ["Катя"] }); // mafia
    const recruit = game.submitStep({ targets: ["Вика"] });
    expect(recruit?.tone).toBe("success");
    expect(roleOf(game, "Вика")).toBe("sectarian");

    game.startVoting();
    game.skipVoting();
    game.submitStep({ targets: ["Зоя"] }); // mafia
    const second = game.submitStep({ targets: ["Гена"] }); // limit reached (2)
    expect(second?.tone).toBe("error");
    expect(roleOf(game, "Гена")).toBe("civilian");
  });

  it("recruited and killed the same night: skips the turn, dies at dawn", () => {
    const game = setup();
    game.startDealtGame();
    const roles = ["mafia", "sectarian", "detective", "doctor", "civilian", "civilian", "civilian", "civilian", "civilian", "civilian"] as const;
    game.players = NAMES.map((name, i) => ({ name, role: roles[i]!, alive: true, luckUsed: false }));
    game.rolesInGame = ["mafia", "sectarian", "detective", "doctor"];
    game.sectariansCreated = 1;
    game.finishDealing();

    game.submitStep({ targets: ["Вика"] }); // mafia shoots the detective
    game.submitStep({ targets: ["Вика"] }); // sect recruits the detective
    game.submitStep({}); // detective skips
    game.submitStep({ targets: ["Даша"] }); // doctor heals someone else

    expect(aliveOf(game, "Вика")).toBe(false);
    expect(roleOf(game, "Вика")).toBe("detective");
    expect(game.lastLog).toMatchObject({ deaths: ["Вика"], recruited: [], recruitedButDied: ["Вика"] });
  });

  describe("recruited by the sect tonight", () => {
    const sectGame = (maxSectarians = 3) => {
      const game = setup();
      game.config.maxSectarians = maxSectarians;
      game.startDealtGame();
      const roles = ["mafia", "sectarian", "detective", "doctor", "civilian", "civilian", "civilian", "civilian", "civilian", "civilian"] as const;
      game.players = NAMES.map((name, i) => ({ name, role: roles[i]!, alive: true, luckUsed: false }));
      game.rolesInGame = ["mafia", "sectarian", "detective", "doctor"];
      game.sectariansCreated = 1;
      game.finishDealing();
      expect(game.steps.map((s) => s.role)).toEqual(["mafia", "sectarian", "detective", "doctor"]);
      return game;
    };

    it("a recruited player skips their choice, killed players still act", () => {
      const game = sectGame();
      game.submitStep({ targets: ["Гена"] }); // mafia shoots the doctor
      game.submitStep({ targets: ["Вика"] }); // sect recruits the detective
      expect(game.recruitedTonight).toEqual(["Вика"]);
      expect(game.currentActors).toEqual([]);
      expect(() => game.submitStep({ targets: ["Аня"] })).toThrow(/пропускает ход/);
      expect(game.submitStep({})).toBeNull();

      expect(game.currentActors.map((p) => p.name)).toEqual(["Гена"]); // shot doctor still heals
      game.submitStep({ targets: ["Даша"] });

      expect(game.phase).toBe("day");
      expect(aliveOf(game, "Гена")).toBe(false);
      expect(game.lastLog?.actions.find((a) => a.role === "doctor")).toMatchObject({ type: "heal", targets: ["Даша"] });
      expect(roleOf(game, "Вика")).toBe("sectarian");
      const skipped = game.lastLog?.actions.find((a) => a.role === "detective");
      expect(skipped).toMatchObject({ type: "skip", actor: "Вика", result: "завербован в секту — ход пропущен" });
    });

    it("a rejected recruit (limit reached) does not block the turn", () => {
      const game = sectGame(1);
      game.submitStep({ targets: [] });
      expect(game.submitStep({ targets: ["Вика"] })?.tone).toBe("error");
      expect(game.recruitedTonight).toEqual([]);
      expect(game.submitStep({ targets: ["Аня"] })?.tone).toBe("error"); // detective finds mafia
      expect(roleOf(game, "Вика")).toBe("detective");
    });
  });

  it("ends the game when a team wins and stays over", () => {
    const game = setup();
    game.startDealtGame();
    game.players = NAMES.slice(0, 6).map((name, i) => ({
      name,
      role: i === 0 ? "mafia" : "civilian",
      alive: true,
      luckUsed: false,
    }));
    game.rolesInGame = ["mafia"];
    game.finishDealing();
    game.finishNight();
    game.startVoting();
    game.changeVote("Аня", 1);
    game.config.fortuneRounds = 0;
    game.finishVoting();
    expect(game.phase).toBe("gameOver");
    expect(game.winner?.team).toBe("town");
    game.startVoting();
    expect(game.phase).toBe("gameOver");
  });
});
