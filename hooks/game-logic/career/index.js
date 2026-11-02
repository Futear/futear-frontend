import { now } from "@/lib/date/now";

/* =========================================================
   NORMALIZE
========================================================= */

function normalize(str = "") {
  return String(str)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

/* =========================================================
   HELPERS
========================================================= */

function getEntityId(entity) {
  if (entity == null) return null;

  if (typeof entity === "string" || typeof entity === "number") {
    return String(entity);
  }

  const id = entity._id ?? entity.id ?? null;

  return id == null ? null : String(id);
}

function getDateValue(value) {
  return value || null;
}

function getProbability(value) {
  if (value == null || value === "") return 0;

  const probability = Number(value);

  return Number.isFinite(probability) ? Math.max(0, probability) : 0;
}

/* =========================================================
   BUILD CAREER STEPS

   Soporta:
   1. content.career
   2. content.careerHistory
   3. player.careerHistory
   4. player.career

   step.index conserva el índice ORIGINAL de la carrera.
   Todas las revelaciones utilizan ese índice, incluso
   cuando se descartan entradas inválidas.
========================================================= */

function buildCareerSteps(player, content) {
  const history = Array.isArray(content?.career)
    ? content.career
    : Array.isArray(content?.careerHistory)
      ? content.careerHistory
      : Array.isArray(player?.careerHistory)
        ? player.careerHistory
        : Array.isArray(player?.career)
          ? player.career
          : [];

  const retirementDate = player?.retirementDate || null;

  const currentClubId = getEntityId(player?.currentClub);

  const normalizedSteps = history
    .map((step, index) => {
      const clubId = getEntityId(step?.clubId ?? step?.club ?? null);

      const clubName =
        step?.clubName || step?.club?.shortName || step?.club?.name || null;

      const logo =
        step?.logoUrl ||
        step?.logo ||
        step?.club?.logoUrl ||
        step?.club?.logo ||
        step?.club?.shieldImage ||
        step?.club?.image ||
        null;

      const country = step?.country || step?.club?.country || null;

      const from = getDateValue(step?.fromDate || step?.from);

      const to = getDateValue(step?.toDate || step?.to);

      const probability = getProbability(step?.probability);

      const isCurrentClub = Boolean(
        currentClubId && clubId && currentClubId === clubId,
      );

      const isLastInSourceHistory = index === history.length - 1;

      const isRetirementClub = isLastInSourceHistory && Boolean(retirementDate);

      return {
        // Índice original, no la posición posterior al filtro.
        index,

        clubId,
        clubName: clubName || "Club desconocido",
        logo,
        country,
        from,
        to,
        probability,

        retirementDate,
        currentClubId,
        isCurrentClub,
        isRetirementClub,
      };
    })
    .filter((step) => {
      // No incluir entradas completamente vacías.
      const hasClubId = Boolean(step.clubId);

      const hasUsefulName = step.clubName !== "Club desconocido";

      return hasClubId || hasUsefulName;
    });

  return normalizedSteps;
}

/* =========================================================
   FORCED CLUBS

   En un scope de club, revela los pasos que corresponden
   al club del scope.

   Se devuelven SIEMPRE los índices originales.
========================================================= */

function getForcedClubIndexes(steps, datasets) {
  const scopeId = getEntityId(datasets?.scopeId);

  if (!scopeId) {
    return [];
  }

  return steps
    .filter((step) => step.clubId && String(step.clubId) === scopeId)
    .map((step) => step.index);
}

/* =========================================================
   WEIGHTED RANDOM

   Selecciona según probability.
   Si todos los pesos son cero, selecciona uniformemente.
========================================================= */

function weightedRandom(items, getWeight) {
  if (!Array.isArray(items) || items.length === 0) {
    return null;
  }

  const weights = items.map((item) => {
    return getProbability(getWeight(item));
  });

  const total = weights.reduce((sum, weight) => sum + weight, 0);

  if (total <= 0) {
    return items[Math.floor(Math.random() * items.length)];
  }

  let random = Math.random() * total;

  for (let i = 0; i < items.length; i++) {
    random -= weights[i];

    if (random < 0) {
      return items[i];
    }
  }

  return items[items.length - 1];
}

/* =========================================================
   INITIAL REVEAL

   Reglas:
   1. Si el scope tiene clubes forzados, revela esos clubes.
   2. Si no los tiene, revela un club ponderado por probability.
   3. Si no hay pesos positivos, elige uno al azar.
   4. Siempre devuelve índices originales.
========================================================= */

function getInitialReveal(steps, forcedClubIndexes) {
  if (forcedClubIndexes.length > 0) {
    return {
      revealed: [...new Set(forcedClubIndexes)],
      lastRevealedIndex: forcedClubIndexes[0],
    };
  }

  const initialStep = weightedRandom(steps, (step) => step.probability);

  if (!initialStep) {
    return {
      revealed: [],
      lastRevealedIndex: null,
    };
  }

  return {
    revealed: [initialStep.index],
    lastRevealedIndex: initialStep.index,
  };
}

/* =========================================================
   RESOLVE PLAYER
========================================================= */

function resolveCareerPlayer(content) {
  return (
    content?.player ||
    content?.payload?.player ||
    content?.payload?.payload?.player ||
    null
  );
}

/* =========================================================
   END STATE
========================================================= */

function createEndState(
  state,
  { win = false, timeLeft = state.timeLeft } = {},
) {
  const nextState = {
    ...state,
    timeLeft,
    gameOver: true,
    gameWon: win,
    isSubmitting: false,
    endedAt: now(),
  };

  return {
    phase: "END",
    state: nextState,
    result: {
      win,
      gameData: nextState,
    },
  };
}

/* =========================================================
   LOGIC
========================================================= */

export const careerLogic = {
  /* =======================================================
     SETUP
  ======================================================= */

  setup: ({ datasets, content, mode }) => {
    const player = resolveCareerPlayer(content);

    if (!player) {
      console.error("[careerLogic] Missing player in content", content);

      return {
        state: null,
        context: {
          forcedClubIndexes: [],
        },
      };
    }

    const steps = buildCareerSteps(player, content);

    if (steps.length === 0) {
      console.error("[careerLogic] Missing career history", {
        playerId: player?._id || player?.id,
        content,
      });

      return {
        state: null,
        context: {
          forcedClubIndexes: [],
        },
      };
    }

    const forcedClubIndexes = getForcedClubIndexes(steps, datasets);

    const {
      revealed: initialRevealed,
      lastRevealedIndex: initialLastRevealedIndex,
    } = getInitialReveal(steps, forcedClubIndexes);

    /* =====================================================
       GAME MODE

       normal:
         lives = null
         timeLeft = null

       lives:
         lives = mode.baseValue
         timeLeft = null

       time:
         lives = null
         timeLeft = mode.baseValue
    ===================================================== */

    const isLivesMode = mode?.type === "lives";
    const isTimeMode = mode?.type === "time";

    const configuredLives = Number(
      mode?.baseValue ?? (steps.length > 6 ? 5 : 3),
    );

    const configuredTime = Number(mode?.baseValue ?? 60);

    const initialLives = isLivesMode
      ? Math.max(0, Number.isFinite(configuredLives) ? configuredLives : 3)
      : null;

    const initialTime = isTimeMode
      ? Math.max(0, Number.isFinite(configuredTime) ? configuredTime : 60)
      : null;

    return {
      state: {
        player,
        steps,

        // Siempre hay al menos un club revelado si existe
        // una carrera válida.
        revealed: initialRevealed,

        // Permite destacar y desplazar la timeline al club
        // revelado inicialmente.
        lastRevealedIndex: initialLastRevealedIndex,

        selectedPlayer: null,
        input: "",

        lives: initialLives,
        timeLeft: initialTime,
        gameMode: mode?.type || "normal",

        startedAt: now(),
        endedAt: null,

        gameOver: false,
        gameWon: false,

        isSubmitting: false,
        isValidSelection: false,
      },

      context: {
        forcedClubIndexes,
      },
    };
  },

  /* =======================================================
     RESOLVER
  ======================================================= */

  resolver: ({ state, context, action, mode }) => {
    if (!state || !action) {
      return null;
    }

    if (state.gameOver) {
      return null;
    }

    switch (action.type) {
      /* ===================================================
         INPUT
      =================================================== */

      case "SET_INPUT": {
        const nextInput =
          typeof action.payload === "string" ? action.payload : "";

        if (
          state.input === nextInput &&
          state.selectedPlayer === null &&
          state.isValidSelection === false
        ) {
          return null;
        }

        return {
          state: {
            ...state,
            input: nextInput,
            selectedPlayer: null,
            isValidSelection: false,
          },
        };
      }

      /* ===================================================
         PLAYER
      =================================================== */

      case "SET_PLAYER": {
        const nextPlayer = action.payload || null;

        const nextInput =
          nextPlayer?.fullName ||
          nextPlayer?.shortName ||
          nextPlayer?.name ||
          "";

        const nextValid = Boolean(nextPlayer);

        const currentPlayerId = getEntityId(state.selectedPlayer);

        const nextPlayerId = getEntityId(nextPlayer);

        if (
          String(currentPlayerId || "") === String(nextPlayerId || "") &&
          state.input === nextInput &&
          state.isValidSelection === nextValid
        ) {
          return null;
        }

        return {
          state: {
            ...state,
            selectedPlayer: nextPlayer,
            input: nextInput,
            isValidSelection: nextValid,
          },
        };
      }

      /* ===================================================
         VALID SELECTION

         Evita renders innecesarios cuando el autocomplete
         vuelve a informar el mismo valor.
      =================================================== */

      case "SET_VALID_SELECTION": {
        const nextValue = Boolean(action.payload);

        if (state.isValidSelection === nextValue) {
          return null;
        }

        return {
          state: {
            ...state,
            isValidSelection: nextValue,
          },
        };
      }

      /* ===================================================
         TIME END
      =================================================== */

      case "TIME_END": {
        if (mode?.type !== "time") {
          return null;
        }

        return createEndState(state, {
          win: false,
          timeLeft: 0,
        });
      }

      /* ===================================================
         TIMER
      =================================================== */

      case "TICK": {
        if (mode?.type !== "time") {
          return null;
        }

        const currentTime = Number(state.timeLeft);

        if (!Number.isFinite(currentTime)) {
          return null;
        }

        const nextTime = Math.max(0, currentTime - 1);

        if (nextTime <= 0) {
          return createEndState(state, {
            win: false,
            timeLeft: 0,
          });
        }

        return {
          state: {
            ...state,
            timeLeft: nextTime,
          },
        };
      }

      /* ===================================================
         SUBMIT
      =================================================== */

      case "SUBMIT": {
        if (!state.selectedPlayer && !state.input) {
          return null;
        }

        const player = state.player;

        /* =================================================
           CHECK CORRECT ANSWER
        ================================================= */

        const selectedId = getEntityId(state.selectedPlayer);
        const playerId = getEntityId(player);

        const selectedName =
          state.selectedPlayer?.fullName ||
          state.selectedPlayer?.shortName ||
          state.selectedPlayer?.name ||
          "";

        const playerName =
          player?.fullName || player?.shortName || player?.name || "";

        const matchingIds = Boolean(
          selectedId && playerId && selectedId === playerId,
        );

        const matchingSelectedName = Boolean(
          selectedName &&
          playerName &&
          normalize(selectedName) === normalize(playerName),
        );

        const matchingInput = Boolean(
          state.input &&
          playerName &&
          normalize(state.input) === normalize(playerName),
        );

        const isCorrect = matchingIds || matchingSelectedName || matchingInput;

        /* =================================================
           CORRECT
        ================================================= */

        if (isCorrect) {
          return createEndState(state, {
            win: true,
            timeLeft: state.timeLeft,
          });
        }

        /* =================================================
           WRONG ANSWER: FIND AVAILABLE CLUBS

           IMPORTANT:
           revealed y forcedClubIndexes contienen índices
           originales. Por eso comparamos contra step.index,
           nunca contra la posición del array.
        ================================================= */

        const forcedIndexes = Array.isArray(context?.forcedClubIndexes)
          ? context.forcedClubIndexes
          : [];

        const revealedIndexes = Array.isArray(state.revealed)
          ? state.revealed
          : [];

        const revealedSet = new Set(revealedIndexes);
        const forcedSet = new Set(forcedIndexes);

        const availableToReveal = state.steps.filter(
          (step) => !revealedSet.has(step.index) && !forcedSet.has(step.index),
        );

        /* =================================================
           REVEAL

           probability determina el peso de cada club.
           Los clubes con peso cero no se seleccionan mientras
           exista algún club disponible con peso positivo.
           Si todos los pesos son cero, se elige al azar.
        ================================================= */

        let nextRevealed = revealedIndexes;
        let lastRevealedIndex = state.lastRevealedIndex;

        if (availableToReveal.length > 0) {
          const selectedStep = weightedRandom(
            availableToReveal,
            (step) => step.probability,
          );

          if (selectedStep && !revealedSet.has(selectedStep.index)) {
            nextRevealed = [...revealedIndexes, selectedStep.index];

            lastRevealedIndex = selectedStep.index;
          }
        }

        /* =================================================
           LIVES
        ================================================= */

        let nextLives = state.lives;

        if (mode?.type === "lives") {
          nextLives = Math.max(0, Number(state.lives ?? 0) - 1);
        }

        const nextState = {
          ...state,

          input: "",
          selectedPlayer: null,
          isValidSelection: false,
          isSubmitting: false,

          revealed: nextRevealed,
          lastRevealedIndex,

          lives: nextLives,
        };

        /* =================================================
           LOSE - LIVES
        ================================================= */

        if (mode?.type === "lives" && nextLives <= 0) {
          return createEndState(nextState, {
            win: false,
            timeLeft: nextState.timeLeft,
          });
        }

        /* =================================================
           CONTINUE
        ================================================= */

        return {
          state: nextState,
        };
      }

      /* ===================================================
         DEFAULT
      =================================================== */

      default:
        return null;
    }
  },
};
