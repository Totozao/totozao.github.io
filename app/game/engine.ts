import {
  FIRST_NIGHT_INTRO_ORDER,
  NIGHT_ORDER,
  ROLES,
  TEAM_NAMES,
  isEvil,
  isLaw,
  teamOf,
  type NightActionKind,
  type RoleId,
  type Team,
} from "./roles";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface Player {
  name: string;
  /** `null` until the host identifies the player on the first night. */
  role: RoleId | null;
  alive: boolean;
  /** Lucky guy already used up the one hit they survive. */
  luckUsed: boolean;
}

export interface GameConfig {
  disabledRoles: RoleId[];
  mafiaCount: number;
  maxSectarians: number;
  fortuneRounds: number;
  /** Maniac picks this many targets (1 or 2); with 2 the fortune wheel picks the one who is attacked. */
  maniacTargets: number;
}

export interface NightStep {
  role: RoleId;
  /** How many players the host has to identify for this role (0 = none). */
  identifyCount: number;
  /** Whether the role performs its night action during this step. */
  act: boolean;
}

export type ActionType = NightActionKind | "skip";

export interface NightAction {
  role: RoleId;
  type: ActionType;
  /** Display name of whoever acted (player names or role name). */
  actor: string;
  targets: string[];
  /** Human-readable result of a check/compare/recruit. */
  result?: string;
  /** Recruit was accepted (limit not exceeded and target not a sectarian). */
  accepted?: boolean;
  /** Maniac's two picks when the fortune wheel chose the actual victim. */
  candidates?: string[];
}

export interface NightOutcome {
  players: Player[];
  deaths: string[];
  saved: string[];
  luckyUsed: string[];
  recruited: string[];
  /** Recruited this night but killed too: they woke with the sect, but this was their last night. */
  recruitedButDied: string[];
}

export interface Winner {
  team: Team | "draw";
  message: string;
}

export type Rng = () => number;

export const MIN_PLAYERS = 6;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export const clampInt = (value: unknown, min: number, fallback: number, max = Infinity): number => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : fallback;
};

export const normalizeConfig = (config: GameConfig): GameConfig => ({
  disabledRoles: [...new Set(config.disabledRoles)],
  mafiaCount: clampInt(config.mafiaCount, 0, 1),
  maxSectarians: clampInt(config.maxSectarians, 0, 2),
  fortuneRounds: clampInt(config.fortuneRounds, 0, 2),
  maniacTargets: clampInt(config.maniacTargets, 1, 1, 2),
});

/** How many targets a role picks at night. */
export const targetCountFor = (role: RoleId, config: Pick<GameConfig, "maniacTargets">): number => {
  if (ROLES[role].nightAction === "compare") return 2;
  if (role === "maniac") return clampInt(config.maniacTargets, 1, 1, 2);
  return 1;
};

/** Unbiased in-place-free Fisher–Yates shuffle. */
export const shuffle = <T>(items: readonly T[], rng: Rng = Math.random): T[] => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
};

export const pickRandom = <T>(items: readonly T[], rng: Rng = Math.random): T | undefined =>
  items[Math.floor(rng() * items.length)];

const isEnabled = (config: GameConfig, role: RoleId) => !config.disabledRoles.includes(role);

/** Roles that take part in a game where the host identifies players manually. */
export const rolesForManualGame = (config: GameConfig): RoleId[] =>
  NIGHT_ORDER.concat(["lucky-guy"]).filter((role) => {
    if (!isEnabled(config, role)) return false;
    if (role === "mafia") return config.mafiaCount > 0;
    if (role === "sectarian") return config.maxSectarians > 0;
    return true;
  });

/** Players who hold `role`; the mafia step is performed by the whole mafia team. */
export const holdersOf = (players: readonly Player[], role: RoleId): Player[] =>
  role === "mafia"
    ? players.filter((p) => p.role !== null && teamOf(p.role) === "mafia")
    : players.filter((p) => p.role === role);

export const aliveHoldersOf = (players: readonly Player[], role: RoleId): Player[] =>
  holdersOf(players, role).filter((p) => p.alive);

// ---------------------------------------------------------------------------
// Role dealing (master mode)
// ---------------------------------------------------------------------------

/**
 * Deals roles to players. Evil roles are capped at roughly a third of the table
 * (but the configured mafia count is always honoured) so games stay balanced.
 */
export const dealRoles = (names: readonly string[], rawConfig: GameConfig, rng: Rng = Math.random): Player[] => {
  const config = normalizeConfig(rawConfig);
  const count = names.length;
  const enabled = (role: RoleId) => isEnabled(config, role);

  const mafia: RoleId[] = enabled("mafia") ? Array(config.mafiaCount).fill("mafia") : [];
  const otherEvil = (["don", "sectarian", "maniac"] as RoleId[]).filter(
    (role) => enabled(role) && (role !== "sectarian" || config.maxSectarians > 0),
  );
  const maxEvil = Math.max(mafia.length, Math.floor(count / 3));
  const evil = [...mafia, ...otherEvil].slice(0, Math.min(maxEvil, count));

  const townSpecial = (["detective", "doctor", "patrol", "journalist", "lucky-guy"] as RoleId[]).filter(enabled);
  const town = townSpecial.slice(0, count - evil.length);
  const pool: RoleId[] = [...evil, ...town];
  while (pool.length < count) pool.push("civilian");

  const shuffledRoles = shuffle(pool, rng);
  return names.map((name, i) => ({ name, role: shuffledRoles[i]!, alive: true, luckUsed: false }));
};

// ---------------------------------------------------------------------------
// Night
// ---------------------------------------------------------------------------

/** Builds the fixed list of steps for a night. Computed once when the night starts. */
export const buildNightSteps = (
  players: readonly Player[],
  rolesInGame: readonly RoleId[],
  config: GameConfig,
  night: number,
): NightStep[] => {
  const inGame = (role: RoleId) => rolesInGame.includes(role);
  const isFirstNight = night === 0;
  const steps: NightStep[] = [];

  const identifyCountFor = (role: RoleId) => {
    if (!isFirstNight || !inGame(role)) return 0;
    if (players.some((p) => p.role === role)) return 0;
    return role === "mafia" ? config.mafiaCount : 1;
  };

  if (isFirstNight) {
    for (const role of FIRST_NIGHT_INTRO_ORDER) {
      const identifyCount = identifyCountFor(role);
      if (identifyCount > 0) steps.push({ role, identifyCount, act: false });
    }
  }

  const detectiveAlive = aliveHoldersOf(players, "detective").length > 0;
  const detectivePending = isFirstNight && inGame("detective") && !players.some((p) => p.role === "detective");

  for (const role of NIGHT_ORDER) {
    const def = ROLES[role];
    const roleInGame = role === "mafia" ? inGame("mafia") || inGame("don") : inGame(role);
    if (!roleInGame) continue;

    // Intro steps above are already pushed but have not been executed yet,
    // so the role still has no holder: identify it in the intro step only.
    const introducedTonight = isFirstNight && FIRST_NIGHT_INTRO_ORDER.includes(role);
    const identifyCount = introducedTonight ? 0 : identifyCountFor(role);

    let act = def.nightAction !== null && (!isFirstNight || def.actsOnFirstNight);
    if (role === "patrol") act &&= !detectiveAlive && !detectivePending;

    if (identifyCount > 0 || act) steps.push({ role, identifyCount, act });
  }

  return steps;
};

/**
 * The doctor can't heal the same player two nights in a row.
 * Returns the player healed on the previous night (if any) — they are blocked tonight.
 */
export const blockedHealTarget = (previousNightActions: readonly NightAction[] | undefined): string | null =>
  previousNightActions?.find((a) => a.role === "doctor" && a.type === "heal")?.targets[0] ?? null;

export const detectiveCheck = (targetRole: RoleId | null) =>
  isEvil(targetRole) ? "мафия/сектант/маньяк" : "мирный";

export const donCheck = (targetRole: RoleId | null) => (isLaw(targetRole) ? "закон (детектив/патрульный)" : "не закон");

export const journalistCompare = (a: RoleId | null, b: RoleId | null) =>
  teamOf(a) === teamOf(b) ? "одна команда" : "разные команды";

/**
 * Applies all actions of a night at once ("dawn"). Every kill attempt is one
 * hit; each heal cancels one hit; an unused lucky guy absorbs one more hit.
 * Recruits apply only to players who survive the night.
 */
export const resolveNight = (players: readonly Player[], actions: readonly NightAction[]): NightOutcome => {
  const count = (type: ActionType) => {
    const map = new Map<string, number>();
    for (const action of actions) {
      if (action.type !== type) continue;
      for (const target of action.targets) map.set(target, (map.get(target) ?? 0) + 1);
    }
    return map;
  };
  const hits = count("kill");
  const heals = count("heal");
  const recruits = new Set(
    actions.filter((a) => a.type === "recruit" && a.accepted).flatMap((a) => a.targets),
  );

  const outcome: NightOutcome = {
    players: [],
    deaths: [],
    saved: [],
    luckyUsed: [],
    recruited: [],
    recruitedButDied: [],
  };

  outcome.players = players.map((original) => {
    const player = { ...original };
    if (!player.alive) return player;

    const attempts = hits.get(player.name) ?? 0;
    if (attempts > 0) {
      let remaining = Math.max(attempts - (heals.get(player.name) ?? 0), 0);
      if (remaining < attempts) outcome.saved.push(player.name);
      if (remaining > 0 && player.role === "lucky-guy" && !player.luckUsed) {
        remaining--;
        player.luckUsed = true;
        outcome.luckyUsed.push(player.name);
      }
      if (remaining > 0) {
        player.alive = false;
        outcome.deaths.push(player.name);
        outcome.saved = outcome.saved.filter((name) => name !== player.name);
      }
    }

    if (recruits.has(player.name) && player.role !== "sectarian") {
      if (player.alive) {
        player.role = "sectarian";
        outcome.recruited.push(player.name);
      } else {
        outcome.recruitedButDied.push(player.name);
      }
    }
    return player;
  });

  return outcome;
};

// ---------------------------------------------------------------------------
// Voting
// ---------------------------------------------------------------------------

export type VoteResult = { kind: "none" } | { kind: "tie"; names: string[] } | { kind: "kick"; target: string };

export const tallyVotes = (votes: Readonly<Record<string, number>>): VoteResult => {
  const max = Math.max(0, ...Object.values(votes));
  if (max === 0) return { kind: "none" };
  const leaders = Object.keys(votes).filter((name) => votes[name] === max);
  return leaders.length === 1 ? { kind: "kick", target: leaders[0]! } : { kind: "tie", names: leaders };
};

// ---------------------------------------------------------------------------
// Win conditions
// ---------------------------------------------------------------------------

export const checkWinner = (players: readonly Player[]): Winner | null => {
  const alive = players.filter((p) => p.alive);
  if (alive.length === 0) return { team: "draw", message: "Ничья! В городе никого не осталось." };

  const evilTeams = new Set(alive.filter((p) => isEvil(p.role)).map((p) => teamOf(p.role)));
  if (evilTeams.size === 0) {
    return { team: "town", message: "Победа мирных! Все враги города уничтожены." };
  }

  if (alive.length === 2 && alive.some((p) => isLaw(p.role)) && alive.some((p) => isEvil(p.role))) {
    return { team: "town", message: "Победа мирных (шоудаун)! Представитель закона одолел преступника 1 на 1." };
  }

  if (evilTeams.size === 1) {
    const [team] = evilTeams as Set<Team>;
    const members = alive.filter((p) => teamOf(p.role) === team).length;
    if (members >= alive.length - members) {
      return { team: team!, message: `Победа команды «${TEAM_NAMES[team!]}»! Город захвачен.` };
    }
  }

  return null;
};
