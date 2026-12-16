import {
  MIN_PLAYERS,
  aliveHoldersOf,
  blockedHealTarget,
  buildNightSteps,
  checkWinner,
  dealRoles,
  detectiveCheck,
  donCheck,
  journalistCompare,
  normalizeConfig,
  pickRandom,
  resolveNight,
  rolesForManualGame,
  targetCountFor,
  tallyVotes,
  type GameConfig,
  type NightAction,
  type NightOutcome,
  type NightStep,
  type Player,
  type Winner,
} from "~/game/engine";
import { NIGHT_ORDER, ROLES, isEvil, type RoleId } from "~/game/roles";

export type GamePhase = "setup" | "dealing" | "night" | "day" | "voting" | "gameOver";
export type GameMode = "manual" | "dealt";

export interface NightLog extends Omit<NightOutcome, "players"> {
  night: number;
  actions: NightAction[];
}

export interface FortuneWheel {
  target: string;
  chosen: string;
}

export interface StepInput {
  /** Players identified for the role on the first night. */
  identified?: string[];
  /** Targets of the action; empty means the action is skipped. */
  targets?: string[];
}

export interface StepFeedback {
  tone: "success" | "error" | "info" | "warning";
  title: string;
  message: string;
}

export const useGameStore = defineStore(
  "game",
  () => {
    // --- setup ---------------------------------------------------------------
    const roster = ref<string[]>([]);
    const lastCircle = ref<string[]>([]);
    const config = ref<GameConfig>({ disabledRoles: [], mafiaCount: 1, maxSectarians: 2, fortuneRounds: 2, maniacTargets: 1 });

    // --- game ----------------------------------------------------------------
    const mode = ref<GameMode>("manual");
    const phase = ref<GamePhase>("setup");
    const players = ref<Player[]>([]);
    const rolesInGame = ref<RoleId[]>([]);
    const sectariansCreated = ref(0);
    const night = ref(0);
    const steps = ref<NightStep[]>([]);
    const stepIndex = ref(0);
    const pendingActions = ref<NightAction[]>([]);
    const logs = ref<NightLog[]>([]);
    const votes = ref<Record<string, number>>({});
    const wheel = ref<FortuneWheel | null>(null);
    /** Night fortune wheel choosing the maniac's victim out of two picks. */
    const nightWheel = ref<{ candidates: string[]; chosen: string } | null>(null);
    const winner = ref<Winner | null>(null);
    const dealtSeen = ref<string[]>([]);

    // --- getters -------------------------------------------------------------
    const alivePlayers = computed(() => players.value.filter((p) => p.alive));
    const currentStep = computed<NightStep | undefined>(() => steps.value[stepIndex.value]);
    const isMasterMode = computed(() => mode.value === "dealt");
    const day = computed(() => night.value + 1);
    const lastLog = computed(() => logs.value.at(-1) ?? null);
    const isFortuneDay = computed(() => day.value <= config.value.fortuneRounds);
    /** Every alive player has one vote, so the total can't exceed the number of alive players. */
    const totalVotes = computed(() => Object.values(votes.value).reduce((sum, n) => sum + n, 0));
    const votesLeft = computed(() => Math.max(alivePlayers.value.length - totalVotes.value, 0));

    /** Player the doctor healed last night; logs hold exactly one entry per night. */
    const doctorBlockedTarget = computed(() => {
      const previous = logs.value.at(-1);
      return previous && previous.night === night.value - 1 ? blockedHealTarget(previous.actions) : null;
    });

    /**
     * Players recruited by the sect earlier tonight. They still change role only
     * at dawn, but they no longer use their own role's action this night.
     */
    const recruitedTonight = computed(() =>
      pendingActions.value.filter((a) => a.type === "recruit" && a.accepted).flatMap((a) => a.targets),
    );

    /** Alive holders of the current step's role, including those recruited tonight. */
    const currentHolders = computed(() => {
      const step = currentStep.value;
      return step ? aliveHoldersOf(players.value, step.role) : [];
    });

    /** Players who actually act during the current step (excluding ones being identified). */
    const currentActors = computed(() => currentHolders.value.filter((p) => !recruitedTonight.value.includes(p.name)));

    const findPlayer = (name: string) => players.value.find((p) => p.name === name);

    // --- setup actions ---------------------------------------------------------
    const addPlayer = (rawName: string) => {
      const name = rawName.trim().replace(/\s+/g, " ");
      if (!name) throw new Error("Введите имя игрока");
      if (roster.value.some((n) => n.toLowerCase() === name.toLowerCase())) {
        throw new Error("Игрок с таким именем уже существует");
      }
      roster.value.push(name);
      return name;
    };

    const removePlayer = (name: string) => {
      roster.value = roster.value.filter((n) => n !== name);
    };

    const isRoleDisabled = (role: RoleId) => config.value.disabledRoles.includes(role);

    const toggleRole = (role: RoleId) => {
      config.value.disabledRoles = isRoleDisabled(role)
        ? config.value.disabledRoles.filter((r) => r !== role)
        : [...config.value.disabledRoles, role];
    };

    const resetGameState = () => {
      players.value = [];
      rolesInGame.value = [];
      sectariansCreated.value = 0;
      night.value = 0;
      steps.value = [];
      stepIndex.value = 0;
      pendingActions.value = [];
      logs.value = [];
      votes.value = {};
      wheel.value = null;
      nightWheel.value = null;
      winner.value = null;
      dealtSeen.value = [];
    };

    const prepareStart = () => {
      if (roster.value.length < MIN_PLAYERS) throw new Error(`Недостаточно игроков (минимум ${MIN_PLAYERS})`);
      config.value = normalizeConfig(config.value);
      if (config.value.mafiaCount * 2 >= roster.value.length) {
        throw new Error("Мафии должно быть меньше половины игроков");
      }
      resetGameState();
      lastCircle.value = [...roster.value];
    };

    const NO_EVIL_ERROR = "Включите хотя бы одну отрицательную роль (мафия, дон, сектант или маньяк)";

    /** Host identifies roles during the first night. */
    const startManualGame = () => {
      prepareStart();
      const roles = rolesForManualGame(config.value);
      if (!roles.some(isEvil)) throw new Error(NO_EVIL_ERROR);
      mode.value = "manual";
      players.value = roster.value.map((name) => ({ name, role: null, alive: true, luckUsed: false }));
      rolesInGame.value = roles;
      startNight(0);
    };

    /** Roles are dealt randomly and shown to each player on the device. */
    const startDealtGame = () => {
      prepareStart();
      const dealt = dealRoles(roster.value, config.value);
      if (!dealt.some((p) => isEvil(p.role))) throw new Error(NO_EVIL_ERROR);
      mode.value = "dealt";
      players.value = dealt;
      rolesInGame.value = [...new Set(players.value.map((p) => p.role!))].filter((r) => r !== "civilian");
      sectariansCreated.value = players.value.filter((p) => p.role === "sectarian").length;
      phase.value = "dealing";
    };

    const markRoleSeen = (name: string) => {
      if (!dealtSeen.value.includes(name)) dealtSeen.value.push(name);
    };

    const finishDealing = () => {
      if (phase.value !== "dealing") return;
      startNight(0);
    };

    const newGame = () => {
      resetGameState();
      phase.value = "setup";
    };

    // --- night -----------------------------------------------------------------
    const startNight = (index: number) => {
      night.value = index;
      steps.value = buildNightSteps(players.value, rolesInGame.value, config.value, index);
      stepIndex.value = 0;
      pendingActions.value = [];
      nightWheel.value = null;
      phase.value = "night";
    };

    const pendingRecruits = () => pendingActions.value.filter((a) => a.type === "recruit" && a.accepted).length;

    const actorLabel = (role: RoleId, identified: string[]) => {
      const names = [...new Set([...aliveHoldersOf(players.value, role).map((p) => p.name), ...identified])];
      return names.length ? names.join(", ") : ROLES[role].name;
    };

    const validateStep = (step: NightStep, identified: string[], targets: string[]) => {
      const unique = (list: string[]) => new Set(list).size === list.length;
      if (identified.length !== step.identifyCount || !unique(identified)) {
        throw new Error(`Выберите игроков на роль «${ROLES[step.role].name}»`);
      }
      for (const name of identified) {
        const player = findPlayer(name);
        if (!player?.alive || player.role !== null) throw new Error(`${name} уже имеет роль`);
      }
      if (!step.act && targets.length) throw new Error("Эта роль сейчас не действует");
      const holders = [...currentHolders.value.map((p) => p.name), ...identified];
      if (targets.length && holders.length && holders.every((name) => recruitedTonight.value.includes(name))) {
        throw new Error("Игрок завербован в секту этой ночью и пропускает ход");
      }
      if (!unique(targets)) throw new Error("Выберите разных игроков");

      const actingNames = new Set([...currentActors.value.map((p) => p.name), ...identified]);
      for (const name of targets) {
        if (!findPlayer(name)?.alive) throw new Error(`Игрок ${name} не в игре`);
        if (actingNames.has(name)) throw new Error("Игрок не может выбрать самого себя");
        if (step.role === "doctor" && name === doctorBlockedTarget.value) {
          throw new Error(`Доктор не может лечить ${name} две ночи подряд`);
        }
      }
      const expected = targetCountFor(step.role, config.value);
      if (targets.length && targets.length !== expected) throw new Error(`Выберите целей: ${expected}`);
    };

    /**
     * Records the current step: identifies players (first night) and stores the
     * action, which is applied together with all others when the night ends.
     */
    const submitStep = (input: StepInput): StepFeedback | null => {
      const step = currentStep.value;
      if (phase.value !== "night" || !step) throw new Error("Сейчас нет ночного хода");
      if (nightWheel.value) throw new Error("Дождитесь Колеса Фортуны");
      const identified = input.identified ?? [];
      const targets = input.targets ?? [];
      validateStep(step, identified, targets);

      for (const name of identified) {
        findPlayer(name)!.role = step.role;
        if (step.role === "sectarian") sectariansCreated.value++;
      }

      // First night with no plain mafia: the don is identified only in the next
      // step, but the mafia kill still happens.
      const donIdentifiedLater =
        night.value === 0 && step.role === "mafia" && rolesInGame.value.includes("don") && !players.value.some((p) => p.role === "don");
      const actorsAlive = currentActors.value.length > 0 || donIdentifiedLater;
      let feedback: StepFeedback | null = null;

      // Every holder of this role was recruited by the sect earlier tonight.
      if (step.act && !actorsAlive && currentHolders.value.length > 0) {
        pendingActions.value.push({
          role: step.role,
          type: "skip",
          actor: currentHolders.value.map((p) => p.name).join(", "),
          targets: [],
          result: "завербован в секту — ход пропущен",
        });
      }

      if (step.act && actorsAlive) {
        const action: NightAction = {
          role: step.role,
          type: targets.length ? ROLES[step.role].nightAction! : "skip",
          actor: actorLabel(step.role, identified),
          targets,
        };
        // Players recruited earlier tonight already count as sectarians for checks.
        const roleOf = (name: string): RoleId | null =>
          recruitedTonight.value.includes(name) ? "sectarian" : (findPlayer(name)?.role ?? null);
        const title = ROLES[step.role].name;
        const [first, second] = targets;

        if (action.type === "check" && first) {
          if (step.role === "don") {
            action.result = donCheck(roleOf(first));
            feedback = { tone: action.result.startsWith("закон") ? "error" : "info", title, message: `${first} — ${action.result}` };
          } else {
            action.result = detectiveCheck(roleOf(first));
            feedback = { tone: isEvil(roleOf(first)) ? "error" : "success", title, message: `${first} — ${action.result}` };
          }
        } else if (action.type === "compare" && first && second) {
          action.result = journalistCompare(roleOf(first), roleOf(second));
          feedback = { tone: action.result === "одна команда" ? "success" : "warning", title, message: `${first} и ${second} — ${action.result}` };
        } else if (action.type === "recruit" && first) {
          const alreadySectarian = roleOf(first) === "sectarian";
          const limitReached = sectariansCreated.value + pendingRecruits() >= config.value.maxSectarians;
          action.accepted = !alreadySectarian && !limitReached;
          action.result = action.accepted ? "завербован (утром)" : alreadySectarian ? "уже в секте" : "лимит сектантов исчерпан";
          feedback = { tone: action.accepted ? "success" : "error", title, message: `${first}: ${action.result}` };
        } else if (action.type === "kill" && step.role === "maniac" && targets.length > 1) {
          // Fortune wheel decides which of the two picks is attacked; the UI
          // animates it and then calls `finishNightWheel` to continue the night.
          const chosen = pickRandom(targets)!;
          action.targets = [chosen];
          action.candidates = [...targets];
          action.result = `Колесо Фортуны выбрало из: ${targets.join(", ")}`;
          pendingActions.value.push(action);
          nightWheel.value = { candidates: [...targets], chosen };
          return null;
        }

        pendingActions.value.push(action);
        if (action.type === "recruit" && action.accepted) activatePatrolIfDetectiveGone();
      }

      advanceStep();
      return feedback;
    };

    /**
     * The patrol replaces the detective in the same night when the detective is
     * recruited by the sect (or turns out not to be at the table on the first
     * night). A detective killed at night or voted out is replaced from the next
     * night — that is handled when the next night's steps are built.
     */
    const activatePatrolIfDetectiveGone = () => {
      if (!rolesInGame.value.includes("patrol")) return;
      if (currentDetectiveActive()) return;
      const upcoming = steps.value.slice(stepIndex.value + 1);
      if (upcoming.some((s) => s.role === "patrol" && s.act)) return;

      const patrolOrder = NIGHT_ORDER.indexOf("patrol");
      const offset = upcoming.findIndex((s) => s.act && NIGHT_ORDER.indexOf(s.role) > patrolOrder);
      const insertAt = stepIndex.value + 1 + (offset === -1 ? upcoming.length : offset);
      steps.value.splice(insertAt, 0, { role: "patrol", identifyCount: 0, act: true });
    };

    /** A detective is alive, not recruited tonight, or still to be identified tonight. */
    const currentDetectiveActive = () => {
      const detectives = aliveHoldersOf(players.value, "detective");
      if (detectives.some((p) => !recruitedTonight.value.includes(p.name))) return true;
      // First night: the detective may simply not be identified yet.
      return night.value === 0 && rolesInGame.value.includes("detective") && !players.value.some((p) => p.role === "detective");
    };

    /** Called after the night wheel animation; the victim was fixed in `submitStep`. */
    const finishNightWheel = (): string | null => {
      if (phase.value !== "night" || !nightWheel.value) return null;
      const { chosen } = nightWheel.value;
      nightWheel.value = null;
      advanceStep();
      return chosen;
    };

    /** First night: nobody has this role, so remove it from the game. */
    const dropCurrentRole = () => {
      const step = currentStep.value;
      if (phase.value !== "night" || !step || step.identifyCount === 0 || nightWheel.value) return;
      const role = step.role;
      rolesInGame.value = rolesInGame.value.filter((r) => r !== role);

      if (role === "mafia" && rolesInGame.value.includes("don")) {
        // No plain mafia, but the don still makes the mafia kill tonight.
        steps.value[stepIndex.value] = { role, identifyCount: 0, act: true };
        return;
      }
      // e.g. maniac intro dropped → its kill step later tonight must go too.
      steps.value = steps.value.filter((s, i) => i <= stepIndex.value || s.role !== role);
      if (role === "detective") activatePatrolIfDetectiveGone();
      advanceStep();
    };

    const advanceStep = () => {
      if (stepIndex.value < steps.value.length - 1) stepIndex.value++;
      else finishNight();
    };

    const finishNight = () => {
      if (phase.value !== "night") return;
      nightWheel.value = null;
      const outcome = resolveNight(players.value, pendingActions.value);
      players.value = outcome.players;
      sectariansCreated.value += outcome.recruited.length;

      if (night.value === 0) {
        for (const player of players.value) player.role ??= "civilian";
        rolesInGame.value = rolesInGame.value.filter((role) => players.value.some((p) => p.role === role));
      }

      const { players: _players, ...summary } = outcome;
      logs.value.push({ night: night.value, actions: [...pendingActions.value], ...summary });
      pendingActions.value = [];
      steps.value = [];
      stepIndex.value = 0;

      if (!endIfWinner()) phase.value = "day";
    };

    // --- day & voting ---------------------------------------------------------------
    const startVoting = () => {
      if (phase.value !== "day") return;
      votes.value = Object.fromEntries(alivePlayers.value.map((p) => [p.name, 0]));
      wheel.value = null;
      phase.value = "voting";
    };

    /** Returns `false` when the vote was rejected. */
    const changeVote = (name: string, delta: 1 | -1): boolean => {
      const current = votes.value[name];
      if (phase.value !== "voting" || wheel.value || current === undefined) return false;
      if (delta > 0 && votesLeft.value === 0) return false;
      if (delta < 0 && current === 0) return false;
      votes.value[name] = current + delta;
      return true;
    };

    /** Returns what happened so the UI can announce it. */
    const finishVoting = (): { kind: "none" | "tie" | "kicked" | "wheel"; target?: string } => {
      if (phase.value !== "voting" || wheel.value) return { kind: "none" };
      const result = tallyVotes(votes.value);
      if (result.kind !== "kick") {
        endDay(null);
        return { kind: result.kind };
      }
      if (isFortuneDay.value) {
        const chosen = pickRandom(alivePlayers.value)!.name;
        wheel.value = { target: result.target, chosen };
        return { kind: "wheel", target: result.target };
      }
      endDay(result.target);
      return { kind: "kicked", target: result.target };
    };

    /** Called after the fortune wheel animation; result was fixed in `finishVoting`. */
    const applyWheel = (): { saved: boolean; target: string; chosen: string } | null => {
      if (phase.value !== "voting" || !wheel.value) return null;
      const { target, chosen } = wheel.value;
      const saved = target === chosen;
      endDay(saved ? null : target);
      return { saved, target, chosen };
    };

    const skipVoting = () => {
      if (phase.value === "voting" && !wheel.value) endDay(null);
    };

    const endDay = (kicked: string | null) => {
      if (kicked) {
        const player = findPlayer(kicked);
        if (player) player.alive = false;
      }
      votes.value = {};
      wheel.value = null;
      lastCircle.value = alivePlayers.value.map((p) => p.name);
      if (!endIfWinner()) startNight(night.value + 1);
    };

    const endIfWinner = () => {
      const result = checkWinner(players.value);
      if (!result) return false;
      winner.value = result;
      phase.value = "gameOver";
      return true;
    };

    return {
      roster,
      lastCircle,
      config,
      mode,
      phase,
      players,
      rolesInGame,
      sectariansCreated,
      night,
      steps,
      stepIndex,
      pendingActions,
      logs,
      votes,
      wheel,
      nightWheel,
      winner,
      dealtSeen,
      alivePlayers,
      currentStep,
      currentActors,
      currentHolders,
      recruitedTonight,
      doctorBlockedTarget,
      isMasterMode,
      day,
      lastLog,
      isFortuneDay,
      totalVotes,
      votesLeft,
      addPlayer,
      removePlayer,
      isRoleDisabled,
      toggleRole,
      startManualGame,
      startDealtGame,
      markRoleSeen,
      finishDealing,
      newGame,
      submitStep,
      dropCurrentRole,
      finishNight,
      finishNightWheel,
      startVoting,
      changeVote,
      finishVoting,
      applyWheel,
      skipVoting,
    };
  },
  {
    persist: {
      storage: piniaPluginPersistedstate.localStorage(),
    },
  },
);
