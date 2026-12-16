export const ROLE_IDS = [
  "mafia",
  "don",
  "sectarian",
  "maniac",
  "detective",
  "patrol",
  "doctor",
  "journalist",
  "lucky-guy",
  "civilian",
] as const;

export type RoleId = (typeof ROLE_IDS)[number];
export type Team = "town" | "mafia" | "sect" | "maniac";
export type NightActionKind = "kill" | "check" | "compare" | "heal" | "recruit";

export interface RoleDef {
  id: RoleId;
  name: string;
  description: string;
  team: Team;
  /** Tailwind gradient used on the role reveal card. */
  color: string;
  /** What the role does at night; `null` means it never wakes up to act. */
  nightAction: NightActionKind | null;
  /** Whether the role uses its action on the very first night (night 0). */
  actsOnFirstNight: boolean;
  /** Prompt shown to the host when the role wakes up. */
  prompt: string;
  /** Whether the host can exclude the role from the game in settings. */
  toggleable: boolean;
}

export const ROLES: Record<RoleId, RoleDef> = {
  mafia: {
    id: "mafia",
    name: "Мафия",
    description: "Команда игроков, которые пытаются обмануть мирных жителей и захватить город. Каждую ночь выбирает одну общую жертву.",
    team: "mafia",
    color: "from-red-600 to-rose-800",
    nightAction: "kill",
    actsOnFirstNight: true,
    prompt: "Мафия выбирает жертву",
    toggleable: true,
  },
  don: {
    id: "don",
    name: "Дон",
    description: "Глава мафии. Проверяет игрока на принадлежность к закону (детектив или патрульный).",
    team: "mafia",
    color: "from-red-700 to-red-900",
    nightAction: "check",
    actsOnFirstNight: true,
    prompt: "Дон выбирает игрока для проверки",
    toggleable: true,
  },
  sectarian: {
    id: "sectarian",
    name: "Сектант",
    description: "Вербует игроков в секту. Общее число сектантов ограничено настройками.",
    team: "sect",
    color: "from-purple-600 to-purple-900",
    nightAction: "recruit",
    actsOnFirstNight: true,
    prompt: "Сектант выбирает игрока для вербовки (можно пропустить)",
    toggleable: true,
  },
  maniac: {
    id: "maniac",
    name: "Маньяк",
    description: "Играет сам за себя и каждую ночь убивает одного игрока. Детектив и патрульный видят его как отрицательную роль.",
    team: "maniac",
    color: "from-orange-600 to-red-800",
    nightAction: "kill",
    actsOnFirstNight: true,
    prompt: "Маньяк выбирает жертву",
    toggleable: true,
  },
  detective: {
    id: "detective",
    name: "Детектив",
    description: "Проверяет игрока: мирный он или нет (мафия, сектант, маньяк).",
    team: "town",
    color: "from-blue-500 to-indigo-700",
    nightAction: "check",
    actsOnFirstNight: true,
    prompt: "Детектив выбирает игрока для проверки",
    toggleable: true,
  },
  patrol: {
    id: "patrol",
    name: "Патрульный",
    description: "Заменяет детектива: начинает проверять игроков после того, как детектив выбыл из игры.",
    team: "town",
    color: "from-cyan-500 to-blue-700",
    nightAction: "check",
    actsOnFirstNight: true,
    prompt: "Патрульный выбирает игрока для проверки",
    toggleable: true,
  },
  doctor: {
    id: "doctor",
    name: "Доктор",
    description: "Каждую ночь лечит одного игрока. Лечение отменяет одно попадание.",
    team: "town",
    color: "from-emerald-500 to-green-700",
    nightAction: "heal",
    actsOnFirstNight: true,
    prompt: "Доктор выбирает игрока для лечения",
    toggleable: true,
  },
  journalist: {
    id: "journalist",
    name: "Журналист",
    description: "Сравнивает двух игроков и узнаёт, играют ли они за одну команду.",
    team: "town",
    color: "from-yellow-500 to-amber-700",
    nightAction: "compare",
    actsOnFirstNight: false,
    prompt: "Журналист выбирает двух игроков",
    toggleable: true,
  },
  "lucky-guy": {
    id: "lucky-guy",
    name: "Везунчик",
    description: "Переживает первое попадание за игру.",
    team: "town",
    color: "from-pink-500 to-rose-700",
    nightAction: null,
    actsOnFirstNight: false,
    prompt: "Познакомьтесь с Везунчиком",
    toggleable: true,
  },
  civilian: {
    id: "civilian",
    name: "Мирный житель",
    description: "Пытается вычислить мафию днём на голосовании.",
    team: "town",
    color: "from-neutral-500 to-neutral-700",
    nightAction: null,
    actsOnFirstNight: false,
    prompt: "",
    toggleable: false,
  },
};

export const TEAM_NAMES: Record<Team, string> = {
  town: "Мирные",
  mafia: "Мафия",
  sect: "Секта",
  maniac: "Маньяк",
};

/** Order in which roles wake up every night. */
export const NIGHT_ORDER: readonly RoleId[] = [
  "mafia",
  "don",
  "sectarian",
  "maniac",
  "detective",
  "patrol",
  "doctor",
  "journalist",
];

/**
 * On the first night these roles are only identified, before anyone acts,
 * so that checks made later that night (don, detective) see correct roles.
 */
export const FIRST_NIGHT_INTRO_ORDER: readonly RoleId[] = [
  "detective",
  "patrol",
  "journalist",
  "lucky-guy",
  "maniac",
];

export const LAW_ROLES: readonly RoleId[] = ["detective", "patrol"];

/** Unidentified players are treated as civilians. */
export const teamOf = (role: RoleId | null): Team => ROLES[role ?? "civilian"].team;
export const isEvil = (role: RoleId | null): boolean => teamOf(role) !== "town";
export const isLaw = (role: RoleId | null): boolean => role !== null && LAW_ROLES.includes(role);
export const roleName = (role: RoleId | null): string => ROLES[role ?? "civilian"].name;
