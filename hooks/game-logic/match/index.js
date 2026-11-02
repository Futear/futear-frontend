import { now } from "@/lib/date/now";

/* =========================================================
   CONSTANTS
========================================================= */

export const PENDING_END_DELAY_MS = 2000;

/* =========================================================
   HELPERS
========================================================= */

function getId(value) {
  if (!value) return null;

  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  const id =
    value?._id ||
    value?.id ||
    value?.entityId ||
    value?.entity?._id ||
    value?.entity?.id ||
    value?.player?._id ||
    value?.player?.id ||
    null;

  return id ? String(id) : null;
}

function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function getName(value) {
  if (!value) return "";

  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  return (
    value?.shortName ||
    value?.name ||
    value?.fullName ||
    value?.title ||
    value?.entity?.shortName ||
    value?.entity?.name ||
    value?.player?.shortName ||
    value?.player?.name ||
    ""
  );
}

function sameEntity(a, b) {
  const aId = getId(a);
  const bId = getId(b);

  if (aId && bId) {
    return aId === bId;
  }

  const aName = normalizeText(getName(a));
  const bName = normalizeText(getName(b));

  return Boolean(aName && bName && aName === bName);
}

/* =========================================================
   CONTENT
========================================================= */

function resolvePayload(content) {
  if (!content) return null;
  return content?.payload || content;
}

function resolveMatch(content) {
  const payload = resolvePayload(content);
  return payload?.match || content?.match || null;
}

function resolveAnswer(content) {
  const payload = resolvePayload(content);
  return payload?.answer || content?.answer || null;
}

function resolveExtraClues(content) {
  const payload = resolvePayload(content);
  const clues = payload?.extraClues || content?.extraClues || [];

  return Array.isArray(clues) ? clues : [];
}

/* =========================================================
   SCOPE
========================================================= */

function resolveScope(content) {
  const payload = resolvePayload(content);

  const context =
    content?.context || payload?.context || payload?.scope?.type || "global";

  const normalized = normalizeText(context);

  if (normalized === "nationalteam") {
    return "nationalTeam";
  }

  if (
    normalized === "club" ||
    normalized === "competition" ||
    normalized === "global"
  ) {
    return normalized;
  }

  return "global";
}

function resolveScopeEntityId(content) {
  return (
    content?.scopeEntityId ||
    content?.scopeId ||
    content?.payload?.scopeEntityId ||
    content?.payload?.scopeId ||
    null
  );
}

/* =========================================================
   ENTITY TYPE
========================================================= */

function getEntityType(entity) {
  if (!entity) return null;

  const rawType =
    entity?.entityType ||
    entity?.type ||
    entity?.entity?.entityType ||
    entity?.entity?.type ||
    null;

  const type = normalizeText(rawType).replace(/[-_]/g, "");

  if (type === "nationalteam" || type === "selection" || type === "seleccion") {
    return "nationalTeam";
  }

  if (type === "team" || type === "club" || type === "clubs") {
    return "club";
  }

  return rawType || null;
}

/* =========================================================
   COMPETITION TYPE
========================================================= */

function getCompetitionType(competition) {
  if (!competition) {
    return null;
  }

  const candidates = [
    competition?.competitionType,
    competition?.competition?.type,
    competition?.entity?.competitionType,
    competition?.entity?.competition?.type,
    competition?.entity?.type,
  ];

  for (const candidate of candidates) {
    const normalized = normalizeText(candidate);

    if (
      normalized === "league" ||
      normalized === "cup" ||
      normalized === "international" ||
      normalized === "award"
    ) {
      return normalized;
    }
  }

  return null;
}

function isCupCompetition(competition) {
  const type = getCompetitionType(competition);

  return type === "cup" || type === "international";
}

/* =========================================================
   TEAM SIDE
========================================================= */

function getTeamSideByScope(match, scopeEntityId) {
  if (!scopeEntityId) {
    return null;
  }

  const scopeId = String(scopeEntityId);

  if (getId(match?.homeTeam) === scopeId) {
    return "home";
  }

  if (getId(match?.awayTeam) === scopeId) {
    return "away";
  }

  return null;
}

/* =========================================================
   GOALS
========================================================= */

function getGoals(match) {
  return Array.isArray(match?.goals) ? match.goals : [];
}

function getScopeScorers(match, scopeEntityId) {
  const side = getTeamSideByScope(match, scopeEntityId);

  if (!side) {
    return [];
  }

  const map = new Map();

  for (const goal of getGoals(match)) {
    if (goal?.team !== side) {
      continue;
    }

    const player = goal?.player;

    if (!player) {
      continue;
    }

    const id = getId(player) || normalizeText(getName(player));

    if (!id) {
      continue;
    }

    const existing = map.get(id);

    if (existing) {
      existing.goals += 1;
    } else {
      map.set(id, {
        entityId: getId(player),
        name: getName(player),
        goals: 1,
        player,
      });
    }
  }

  return Array.from(map.values());
}

/* =========================================================
   SCORERS
========================================================= */

function normalizeScorerPlayers(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  const result = [];

  for (const item of value) {
    const player = item?.player || item;

    if (!player) {
      continue;
    }

    if (result.some((existing) => sameEntity(existing, player))) {
      continue;
    }

    result.push(player);
  }

  return result;
}

function getScorerGoalCount(players, player) {
  if (!Array.isArray(players)) {
    return 0;
  }

  const found = players.find((item) => {
    const candidate = item?.player || item;
    return sameEntity(candidate, player);
  });

  if (!found) {
    return 0;
  }

  return Number(found?.goals ?? found?.count ?? 1);
}

function sameScorerSet(userPlayers, answerPlayers) {
  const user = normalizeScorerPlayers(userPlayers);
  const answer = normalizeScorerPlayers(answerPlayers);

  if (user.length !== answer.length) {
    return false;
  }

  return answer.every((target) => {
    const candidate = user.find((item) => sameEntity(item, target));

    if (!candidate) {
      return false;
    }

    const expectedGoals = getScorerGoalCount(answerPlayers, target);
    const userGoals = getScorerGoalCount(userPlayers, candidate);

    return userGoals === expectedGoals;
  });
}

/* =========================================================
   DATE
========================================================= */

function normalizeDate(value) {
  if (!value) {
    return "";
  }

  const raw = String(value).trim();

  const match = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);

  if (!match) {
    return "";
  }

  const year = match[1];
  const month = match[2].padStart(2, "0");
  const day = match[3].padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getAnswerYear(answer, match) {
  if (answer?.year !== undefined && answer?.year !== null) {
    const year = Number(answer.year);

    return Number.isFinite(year) ? year : null;
  }

  const date = answer?.date || match?.date;

  if (!date) {
    return null;
  }

  const normalized = normalizeDate(date);

  if (!normalized) {
    return null;
  }

  const year = Number(normalized.slice(0, 4));

  return Number.isFinite(year) ? year : null;
}

function getAnswerDate(answer, match) {
  return normalizeDate(answer?.date || match?.date);
}

function isValidCalendarDate(year, month, day) {
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);

  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) {
    return false;
  }

  if (m < 1 || m > 12 || d < 1) {
    return false;
  }

  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();

  return d <= daysInMonth;
}

function parseDateInput(value) {
  const raw = String(value || "").trim();

  if (!raw) {
    return {
      type: "empty",
      valid: false,
    };
  }

  // Año solamente
  if (/^\d{4}$/.test(raw)) {
    const year = Number(raw);

    return {
      type: "year",
      year,
      valid: true,
    };
  }

  // Fecha ISO
  const isoMatch = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);

  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);

    const valid = isValidCalendarDate(year, month, day);

    return {
      type: "date",
      year,
      month,
      day,
      normalized: valid
        ? `${String(year).padStart(4, "0")}-${String(month).padStart(
            2,
            "0",
          )}-${String(day).padStart(2, "0")}`
        : null,
      valid,
    };
  }

  // Compatibilidad DD/MM/YYYY
  const dateMatch = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);

  if (dateMatch) {
    const day = Number(dateMatch[1]);
    const month = Number(dateMatch[2]);
    const year = Number(dateMatch[3]);

    const valid = isValidCalendarDate(year, month, day);

    return {
      type: "date",
      year,
      month,
      day,
      normalized: valid
        ? `${String(year).padStart(4, "0")}-${String(month).padStart(
            2,
            "0",
          )}-${String(day).padStart(2, "0")}`
        : null,
      valid,
    };
  }

  return {
    type: "invalid",
    valid: false,
  };
}

/* =========================================================
   YEAR / DATE FEEDBACK
========================================================= */

function validateYearInput(value, answerValue) {
  const parsed = parseDateInput(value);

  if (!parsed.valid) {
    return false;
  }

  const expectedYear = Number(answerValue);

  if (!Number.isFinite(expectedYear)) {
    return false;
  }

  return parsed.year === expectedYear;
}

function getYearFeedback({ userInput, match, answer }) {
  const expectedDate = getAnswerDate(answer, match);
  const expectedYear = getAnswerYear(answer, match);

  const parsed = parseDateInput(userInput);

  // Input inválido
  if (!parsed.valid) {
    return {
      correct: false,
      exactDate: false,
      hasExactDate: false,
      correctDate: expectedDate,
      message: "La fecha introducida no es válida.",
    };
  }

  // =======================================================
  // AÑO SOLAMENTE
  // =======================================================

  if (parsed.type === "year") {
    const correct = parsed.year === Number(expectedYear);

    return {
      correct,
      exactDate: null,
      hasExactDate: false,
      correctDate: expectedDate,
      message: correct
        ? `Correcto — el partido fue en ${parsed.year}.`
        : "Incorrecto — el año no es correcto.",
    };
  }

  // =======================================================
  // FECHA COMPLETA
  // =======================================================

  if (parsed.type === "date") {
    const yearCorrect = parsed.year === Number(expectedYear);

    // El año es incorrecto => SIEMPRE incorrecto.
    if (!yearCorrect) {
      return {
        correct: false,
        exactDate: false,
        hasExactDate: true,
        correctDate: expectedDate,
        message: "Incorrecto — el año no es correcto.",
      };
    }

    // Fecha completamente correcta.
    if (expectedDate && parsed.normalized === expectedDate) {
      return {
        correct: true,
        exactDate: true,
        hasExactDate: true,
        correctDate: expectedDate,
        message: "Correcto — ¡fecha exacta!",
      };
    }

    // =====================================================
    // FECHA INCORRECTA + AÑO CORRECTO
    //
    // Esto cuenta como respuesta correcta, pero no como
    // fecha exacta. El juego entra en pendingEnd.
    // =====================================================

    return {
      correct: true,
      exactDate: false,
      hasExactDate: true,
      correctDate: expectedDate,
      message: expectedDate
        ? "Fecha incorrecta — el año es correcto."
        : "Fecha incorrecta — el año es correcto.",
    };
  }

  return {
    correct: false,
    exactDate: false,
    hasExactDate: false,
    correctDate: expectedDate,
    message: "Incorrecto.",
  };
}

/* =========================================================
   EXTRA CLUES
========================================================= */

function getSafeExtraClues(clues) {
  return Array.isArray(clues) ? clues.filter(Boolean).slice(0, 5) : [];
}

/* =========================================================
   QUESTIONS
========================================================= */

function buildQuestions({ scope, match, answer }) {
  const questions = [];

  // GLOBAL
  if (scope === "global") {
    questions.push({
      key: "teamType",
      type: "teamType",
      label: "¿El partido fue entre clubes o selecciones?",
      shortLabel: "Tipo",
    });
  }

  // GLOBAL / COMPETITION
  if (scope === "global" || scope === "competition") {
    questions.push({
      key: "teams",
      type: "teams",
      label: "¿Qué equipos disputaron el partido?",
      shortLabel: "Equipos",
    });
  } else {
    questions.push({
      key: "opponent",
      type: "opponent",
      label: "¿Contra quién fue el partido?",
      shortLabel: "Rival",
    });
  }

  // COMPETITION
  if (scope !== "competition") {
    questions.push({
      key: "competition",
      type: "competition",
      label: "¿En qué competición se jugó?",
      shortLabel: "Competición",
    });
  }

  // STAGE
  if (isCupCompetition(match?.competition || answer?.competition)) {
    questions.push({
      key: "stage",
      type: "stage",
      label: "¿En qué instancia se jugó?",
      shortLabel: "Instancia",
    });
  }

  // DATE
  questions.push({
    key: "year",
    type: "year",
    label: "¿Cuándo se jugó el partido?",
    shortLabel: "Fecha",
  });

  // SCORERS
  if (scope === "club" || scope === "nationalTeam") {
    questions.push({
      key: "scopeScorers",
      type: "scorers",
      label:
        scope === "club"
          ? "¿Quiénes marcaron los goles del club?"
          : "¿Quiénes marcaron los goles de la selección?",
      shortLabel: "Goleadores",
    });
  }

  return questions;
}

/* =========================================================
   QUESTION ANSWER
========================================================= */

function getQuestionAnswer({ question, match, answer, scopeEntityId }) {
  switch (question.key) {
    case "teamType":
      return getEntityType(answer?.homeTeam);

    case "teams":
      return {
        homeTeam: answer?.homeTeam,
        awayTeam: answer?.awayTeam,
      };

    case "opponent": {
      const scopeSide = getTeamSideByScope(match, scopeEntityId);

      if (scopeSide === "home") {
        return answer?.awayTeam;
      }

      if (scopeSide === "away") {
        return answer?.homeTeam;
      }

      return null;
    }

    case "competition":
      return answer?.competition;

    case "stage":
      return answer?.stage;

    case "year":
      return getAnswerYear(answer, match);

    case "scopeScorers":
      return Array.isArray(answer?.scopeScorers)
        ? answer.scopeScorers
        : getScopeScorers(match, scopeEntityId);

    default:
      return null;
  }
}

/* =========================================================
   TEAM VALIDATION
========================================================= */

function getCorrectTeamSide(value, answerValue) {
  if (!value || !answerValue) {
    return null;
  }

  const home = answerValue?.homeTeam;
  const away = answerValue?.awayTeam;

  if (home && sameEntity(value, home)) {
    return "home";
  }

  if (away && sameEntity(value, away)) {
    return "away";
  }

  return null;
}

/* =========================================================
   VALIDATION
========================================================= */

function validateQuestionAnswer({ question, value, answerValue }) {
  switch (question.type) {
    case "teamType":
      return normalizeText(value) === normalizeText(answerValue);

    case "teams":
      return Boolean(getCorrectTeamSide(value, answerValue));

    case "opponent":
    case "team":
    case "competition":
      return sameEntity(value, answerValue);

    case "stage":
      return normalizeText(value) === normalizeText(answerValue);

    case "year":
      return validateYearInput(value, answerValue);

    case "scorers":
      return sameScorerSet(value, answerValue);

    default:
      return false;
  }
}

/* =========================================================
   TIME HELPERS
========================================================= */

function toTimestamp(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  const timestamp = new Date(value).getTime();

  return Number.isFinite(timestamp) ? timestamp : 0;
}

/* =========================================================
   END STATE
========================================================= */

function createEndState(
  state,
  { win = false, timeLeft = state.timeLeft, feedback = null } = {},
) {
  const finalState = {
    ...state,
    timeLeft,
    gameOver: true,
    gameWon: win,
    isSubmitting: false,
    pendingEnd: false,
    endedAt: now(),
    currentQuestionIndex: state.questions.length,
    revealedExtraClues: state.extraClues.length,
    selectedAnswer: null,
    selectedTeams: [],
    selectedScorers: [],
    lastAttempt: feedback || state.lastAttempt,
  };

  return {
    phase: "END",
    state: finalState,
    result: {
      win,
      gameData: finalState,
    },
  };
}

/* =========================================================
   SETUP
========================================================= */

export const matchLogic = {
  setup: ({ datasets, content, mode }) => {
    const resolvedContent = content?.payload || content;

    const match = resolveMatch(resolvedContent);
    const answer = resolveAnswer(resolvedContent);
    const scope = resolveScope(resolvedContent);
    const scopeEntityId = resolveScopeEntityId(resolvedContent);

    if (
      !match ||
      !answer ||
      !match.homeTeam ||
      !match.awayTeam ||
      !match.competition ||
      !match.date
    ) {
      console.error("[matchLogic] Invalid Match content", resolvedContent);

      return {
        state: null,
        context: {},
      };
    }

    const questions = buildQuestions({
      scope,
      match,
      answer,
    });

    const extraClues = getSafeExtraClues(resolveExtraClues(resolvedContent));

    const isTimeMode = mode?.type === "time";

    const lives = !isTimeMode
      ? Math.max(1, Number(mode?.baseValue ?? 3))
      : null;

    const timeLeft = isTimeMode
      ? Math.max(0, Number(mode?.baseValue ?? 60))
      : null;

    const scopeSide = getTeamSideByScope(match, scopeEntityId);
    const scopeScorers = getScopeScorers(match, scopeEntityId);

    return {
      state: {
        match,
        answer,
        scope,
        scopeEntityId,
        scopeSide,
        questions,

        currentQuestionIndex: 0,

        selectedAnswer: null,
        selectedTeams: [],
        selectedScorers: [],

        correctFields: {},

        extraClues,
        revealedExtraClues: 0,

        gameMode: isTimeMode ? "time" : "lives",

        lives,
        timeLeft,

        startedAt: now(),
        endedAt: null,

        gameOver: false,
        gameWon: false,

        /*
         * Estado intermedio antes de END.
         *
         * IMPORTANTE:
         * - gameWon permanece false.
         * - gameOver permanece false.
         * - currentQuestionIndex NO pasa al final.
         *
         * Esto evita que el motor detecte automáticamente
         * una victoria mientras mostramos el resultado de fecha.
         */
        pendingEnd: false,

        isSubmitting: false,
        mistakes: 0,

        exactDate: null,
        correctDate: null,

        lastAttempt: null,
      },

      context: {
        datasets,
        scope,
        scopeEntityId,
        scopeSide,
        scopeScorers,
      },
    };
  },

  /* =======================================================
     RESOLVER
  ======================================================= */

  resolver: ({ state, context, action, mode }) => {
    if (!state || state.gameOver) {
      return null;
    }

    /*
     * Mientras estamos en pendingEnd no se permite ninguna
     * acción salvo FINALIZE_PENDING_END.
     */
    if (state.pendingEnd && action.type !== "FINALIZE_PENDING_END") {
      return null;
    }

    switch (action.type) {
      /* ===================================================
         SET ANSWER
      =================================================== */

      case "SET_ANSWER":
        return {
          state: {
            ...state,
            selectedAnswer: action.payload ?? null,
          },
        };

      /* ===================================================
         SET TEAMS
      =================================================== */

      case "SET_TEAMS":
        return {
          state: {
            ...state,
            selectedTeams: Array.isArray(action.payload) ? action.payload : [],
          },
        };

      /* ===================================================
         ADD TEAM
      =================================================== */

      case "ADD_TEAM": {
        const team = action.payload;

        if (!team) {
          return null;
        }

        const selectedTeams = Array.isArray(state.selectedTeams)
          ? state.selectedTeams
          : [];

        const exists = selectedTeams.some((item) => sameEntity(item, team));

        if (exists) {
          return null;
        }

        return {
          state: {
            ...state,
            selectedTeams: [team],
          },
        };
      }

      /* ===================================================
         REMOVE TEAM
      =================================================== */

      case "REMOVE_TEAM": {
        const team = action.payload;

        const selectedTeams = Array.isArray(state.selectedTeams)
          ? state.selectedTeams
          : [];

        return {
          state: {
            ...state,
            selectedTeams: selectedTeams.filter(
              (item) => !sameEntity(item, team),
            ),
          },
        };
      }

      /* ===================================================
         ADD SCORER
      =================================================== */

      case "ADD_SCORER": {
        const player = action.payload;

        if (!player) {
          return null;
        }

        const selectedScorers = Array.isArray(state.selectedScorers)
          ? state.selectedScorers
          : [];

        const exists = selectedScorers.some((item) => sameEntity(item, player));

        if (exists) {
          return null;
        }

        return {
          state: {
            ...state,
            selectedScorers: [...selectedScorers, player],
          },
        };
      }

      /* ===================================================
         REMOVE SCORER
      =================================================== */

      case "REMOVE_SCORER": {
        const player = action.payload;

        const selectedScorers = Array.isArray(state.selectedScorers)
          ? state.selectedScorers
          : [];

        return {
          state: {
            ...state,
            selectedScorers: selectedScorers.filter(
              (item) => !sameEntity(item, player),
            ),
          },
        };
      }

      /* ===================================================
         CLEAR
      =================================================== */

      case "CLEAR_ANSWER":
        return {
          state: {
            ...state,
            selectedAnswer: null,
            selectedTeams: [],
            selectedScorers: [],
          },
        };

      /* ===================================================
         SUBMIT
      =================================================== */

      case "SUBMIT": {
        const question = state.questions[state.currentQuestionIndex];

        if (!question) {
          return createEndState(state, {
            win: true,
          });
        }

        let userValue = state.selectedAnswer;

        /* TEAMS */
        if (question.type === "teams") {
          const selectedTeams = Array.isArray(state.selectedTeams)
            ? state.selectedTeams
            : [];

          userValue = selectedTeams[0] || null;
        }

        /* SCORERS */
        if (question.type === "scorers") {
          userValue = Array.isArray(state.selectedScorers)
            ? state.selectedScorers
            : [];
        }

        const answerValue = getQuestionAnswer({
          question,
          match: state.match,
          answer: state.answer,
          scopeEntityId: state.scopeEntityId,
        });

        /* HAS VALUE */
        let hasValue = true;

        if (question.type === "teams") {
          hasValue = Boolean(userValue);
        } else if (question.type === "scorers") {
          hasValue = Array.isArray(userValue) && userValue.length > 0;
        } else {
          hasValue =
            userValue !== null &&
            userValue !== undefined &&
            String(userValue).trim() !== "";
        }

        if (!hasValue) {
          return {
            state: {
              ...state,
              lastAttempt: {
                type: "NO_DATA",
                correct: false,
                question: question.key,
                message: "Completá la respuesta.",
              },
            },
          };
        }

        let validationValue = userValue;

        if (question.type === "teamType") {
          validationValue = normalizeText(userValue);
        }

        /* =================================================
           TEAMS
        ================================================= */

        if (question.type === "teams") {
          const correctSide = getCorrectTeamSide(userValue, answerValue);

          /* CORRECT TEAM */
          if (correctSide) {
            const nextCorrectFields = {
              ...state.correctFields,
              [correctSide === "home" ? "homeTeam" : "awayTeam"]: true,
            };

            const homeFound = Boolean(nextCorrectFields.homeTeam);

            const awayFound = Boolean(nextCorrectFields.awayTeam);

            const bothTeamsFound = homeFound && awayFound;

            if (bothTeamsFound) {
              const nextQuestionIndex = state.currentQuestionIndex + 1;

              const won = nextQuestionIndex >= state.questions.length;

              const nextState = {
                ...state,
                correctFields: nextCorrectFields,
                currentQuestionIndex: nextQuestionIndex,
                selectedAnswer: null,
                selectedTeams: [],
                selectedScorers: [],
                lastAttempt: {
                  type: "CORRECT",
                  question: question.key,
                  correct: true,
                  teamSide: correctSide,
                  message: "¡Equipo correcto! Encontraste los dos equipos.",
                },
              };

              if (won) {
                return {
                  state: {
                    ...nextState,
                    pendingEnd: {
                      win: true,
                      startedAt: now(),
                      durationMs: PENDING_END_DELAY_MS,
                      correctDate:
                        state.correctDate || state.match?.date || null,
                    },
                    gameWon: false,
                    gameOver: false,
                    currentQuestionIndex: state.currentQuestionIndex,
                  },
                };
              }

              return {
                state: nextState,
              };
            }

            return {
              state: {
                ...state,
                correctFields: nextCorrectFields,
                selectedAnswer: null,
                selectedTeams: [],
                lastAttempt: {
                  type: "CORRECT",
                  question: question.key,
                  correct: true,
                  teamSide: correctSide,
                  message: "¡Equipo correcto! Falta encontrar el otro.",
                },
              },
            };
          }

          /* WRONG TEAM */

          const nextRevealedExtraClues = Math.min(
            state.extraClues.length,
            Number(state.revealedExtraClues || 0) + 1,
          );

          const nextMistakes = Number(state.mistakes || 0) + 1;

          const failedState = {
            ...state,
            mistakes: nextMistakes,
            revealedExtraClues: nextRevealedExtraClues,
            selectedAnswer: null,
            selectedTeams: [],
            selectedScorers: [],
            lastAttempt: {
              type: "WRONG",
              question: question.key,
              correct: false,
              message: "Ese equipo no es ninguno de los dos.",
            },
          };

          if (mode?.type === "lives") {
            const nextLives = Math.max(0, Number(state.lives || 0) - 1);

            failedState.lives = nextLives;

            if (nextLives <= 0) {
              return createEndState(failedState, {
                win: false,
                timeLeft: failedState.timeLeft,
                feedback: {
                  type: "WRONG",
                  question: question.key,
                  correct: false,
                  message: "Te quedaste sin vidas.",
                },
              });
            }
          }

          return {
            state: failedState,
          };
        }

        /* =================================================
           RESTO DE PREGUNTAS
        ================================================= */

        const yearFeedback =
          question.type === "year"
            ? getYearFeedback({
                userInput: userValue,
                match: state.match,
                answer: state.answer,
              })
            : null;

        const correct =
          question.type === "year"
            ? yearFeedback.correct
            : validateQuestionAnswer({
                question,
                value: validationValue,
                answerValue,
              });

        let feedbackMessage = correct ? "Correcto" : "Incorrecto";

        if (question.type === "year") {
          feedbackMessage = yearFeedback.message;
        }

        /* =================================================
           CORRECT
        ================================================= */

        if (correct) {
          const nextCorrectFields = {
            ...state.correctFields,
            [question.key]: true,
          };

          const nextQuestionIndex = state.currentQuestionIndex + 1;

          const won = nextQuestionIndex >= state.questions.length;

          const nextExactDate =
            question.type === "year" ? yearFeedback.exactDate : state.exactDate;

          const nextCorrectDate =
            question.type === "year"
              ? yearFeedback.correctDate
              : state.correctDate;

          /*
           * Caso especial:
           *
           * Fecha completa incorrecta pero año correcto.
           *
           * La pregunta cuenta como correcta, pero queremos
           * mostrar el resultado durante unos segundos antes
           * de entrar realmente en END.
           */
          const dateMismatchWin =
            question.type === "year" &&
            yearFeedback.exactDate === false &&
            yearFeedback.hasExactDate === true &&
            won;

          /*
           * Victoria normal:
           * fecha exacta, año solamente correcto u otra pregunta.
           */
          if (won && !dateMismatchWin) {
            const nextState = {
              ...state,
              correctFields: nextCorrectFields,
              currentQuestionIndex: nextQuestionIndex,
              selectedAnswer: null,
              selectedTeams: [],
              selectedScorers: [],
              exactDate: nextExactDate,
              correctDate: nextCorrectDate,
              lastAttempt: {
                type: "CORRECT",
                question: question.key,
                correct: true,
                exactDate:
                  question.type === "year" ? yearFeedback.exactDate : null,
                hasExactDate:
                  question.type === "year" ? yearFeedback.hasExactDate : false,
                correctDate:
                  question.type === "year" ? yearFeedback.correctDate : null,
                message: feedbackMessage,
              },
            };

            return createEndState(nextState, {
              win: true,
              timeLeft: nextState.timeLeft,
              feedback: nextState.lastAttempt,
            });
          }

          /*
           * Fecha incorrecta + año correcto + última pregunta.
           *
           * NO:
           * - gameWon = true
           * - gameOver = true
           * - currentQuestionIndex = questions.length
           *
           * El estado queda realmente en PLAYING hasta que
           * FINALIZE_PENDING_END sea aceptado.
           */
          if (dateMismatchWin) {
            return {
              state: {
                ...state,
                correctFields: nextCorrectFields,

                // Se mantiene en la pregunta actual durante
                // el estado intermedio.
                currentQuestionIndex: state.currentQuestionIndex,

                selectedAnswer: null,
                selectedTeams: [],
                selectedScorers: [],

                exactDate: false,
                correctDate: yearFeedback.correctDate,

                gameWon: false,
                gameOver: false,

                pendingEnd: {
                  win: true,
                  startedAt: now(),
                  durationMs: PENDING_END_DELAY_MS,
                  correctDate: yearFeedback.correctDate,
                  type: "DATE_YEAR_ONLY",
                },

                lastAttempt: {
                  type: "CORRECT",
                  question: question.key,
                  correct: true,
                  exactDate: false,
                  hasExactDate: true,
                  correctDate: yearFeedback.correctDate,

                  // Declarativo: no da la sensación de
                  // que acertó la fecha completa.
                  message: "Fecha incorrecta — el año es correcto.",
                },
              },
            };
          }

          const nextState = {
            ...state,
            correctFields: nextCorrectFields,
            currentQuestionIndex: nextQuestionIndex,
            selectedAnswer: null,
            selectedTeams: [],
            selectedScorers: [],
            exactDate: nextExactDate,
            correctDate: nextCorrectDate,
            lastAttempt: {
              type: "CORRECT",
              question: question.key,
              correct: true,
              exactDate:
                question.type === "year" ? yearFeedback.exactDate : null,
              hasExactDate:
                question.type === "year" ? yearFeedback.hasExactDate : false,
              correctDate:
                question.type === "year" ? yearFeedback.correctDate : null,
              message: feedbackMessage,
            },
          };

          return {
            state: nextState,
          };
        }

        /* =================================================
           WRONG
        ================================================= */

        const nextRevealedExtraClues = Math.min(
          state.extraClues.length,
          Number(state.revealedExtraClues || 0) + 1,
        );

        const nextMistakes = Number(state.mistakes || 0) + 1;

        const failedState = {
          ...state,
          mistakes: nextMistakes,
          revealedExtraClues: nextRevealedExtraClues,
          selectedAnswer: null,
          selectedTeams: [],
          selectedScorers: [],
          lastAttempt: {
            type: "WRONG",
            question: question.key,
            correct: false,
            exactDate:
              question.type === "year"
                ? (yearFeedback?.exactDate ?? false)
                : false,
            correctDate:
              question.type === "year"
                ? (yearFeedback?.correctDate ?? null)
                : null,
            message:
              question.type === "year"
                ? yearFeedback?.message || "Incorrecto."
                : "Incorrecto.",
          },
        };

        if (mode?.type === "lives") {
          const nextLives = Math.max(0, Number(state.lives || 0) - 1);

          failedState.lives = nextLives;

          if (nextLives <= 0) {
            return createEndState(failedState, {
              win: false,
              timeLeft: failedState.timeLeft,
              feedback: {
                type: "WRONG",
                question: question.key,
                correct: false,
                message: "Te quedaste sin vidas.",
              },
            });
          }
        }

        return {
          state: failedState,
        };
      }

      /* ===================================================
         FINALIZE PENDING END
      =================================================== */

      case "FINALIZE_PENDING_END": {
        if (!state.pendingEnd) {
          return null;
        }

        const startedAt = toTimestamp(state.pendingEnd.startedAt);

        const durationMs = Number(
          state.pendingEnd.durationMs ?? PENDING_END_DELAY_MS,
        );

        const currentTime = toTimestamp(now());

        /*
         * La lógica es la que manda.
         *
         * Aunque la UI intente finalizar antes de tiempo,
         * acá se rechaza la transición.
         */
        if (!startedAt || currentTime - startedAt < durationMs) {
          return null;
        }

        return createEndState(
          {
            ...state,
            pendingEnd: false,
          },
          {
            win: state.pendingEnd.win === true,
            timeLeft: state.timeLeft,
            feedback: state.lastAttempt,
          },
        );
      }

      /* ===================================================
         TIME END
      =================================================== */

      case "TIME_END": {
        if (mode?.type !== "time") {
          return null;
        }

        return createEndState(
          {
            ...state,
            lastAttempt: {
              type: "TIME_END",
              correct: false,
              message: "Se terminó el tiempo.",
            },
          },
          {
            win: false,
            timeLeft: 0,
          },
        );
      }

      /* ===================================================
         TICK
      =================================================== */

      case "TICK": {
        if (mode?.type !== "time") {
          return null;
        }

        if (state.pendingEnd) {
          return null;
        }

        const currentTime = Number(state.timeLeft);

        if (!Number.isFinite(currentTime)) {
          return null;
        }

        const nextTime = Math.max(0, currentTime - 1);

        if (nextTime <= 0) {
          return createEndState(
            {
              ...state,
              lastAttempt: {
                type: "TIME_END",
                correct: false,
                message: "Se terminó el tiempo.",
              },
            },
            {
              win: false,
              timeLeft: 0,
            },
          );
        }

        return {
          state: {
            ...state,
            timeLeft: nextTime,
          },
        };
      }

      default:
        return null;
    }
  },
};

/* =========================================================
   EXPORTS
========================================================= */

export {
  getId,
  getName,
  normalizeText,
  sameEntity,
  getEntityType,
  getCompetitionType,
  isCupCompetition,
  normalizeDate,
  parseDateInput,
  getAnswerYear,
  getAnswerDate,
  getYearFeedback,
  validateYearInput,
  buildQuestions,
  getQuestionAnswer,
  validateQuestionAnswer,
  createEndState,
};

export default matchLogic;
