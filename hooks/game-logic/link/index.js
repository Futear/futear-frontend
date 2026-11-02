import { now } from "@/lib/date/now";

/* =========================================================
   HELPERS
========================================================= */

function getId(value) {
  if (!value) {
    return null;
  }

  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  const id = value?._id || value?.id;

  return id ? String(id) : null;
}

/* =========================================================
   CONTENT RESOLUTION
========================================================= */

function resolveLinkContent(content) {
  return (
    content?.link ||
    content?.payload?.link ||
    content?.payload?.payload?.link ||
    content ||
    null
  );
}

/* =========================================================
   VALIDATION
========================================================= */

function validateContent(content) {
  if (!content) {
    return false;
  }

  const targetId = getId(content.targetPlayer);

  if (!targetId) {
    return false;
  }

  if (!Array.isArray(content.linkedPlayers)) {
    return false;
  }

  if (content.linkedPlayers.length !== 5) {
    return false;
  }

  const linkedIds = content.linkedPlayers.map(getId).filter(Boolean);

  if (linkedIds.length !== 5) {
    return false;
  }

  /*
   * 1 jugador objetivo + 5 pistas.
   *
   * Todos deben ser jugadores diferentes.
   */
  const uniqueIds = new Set([targetId, ...linkedIds]);

  if (uniqueIds.size !== 6) {
    return false;
  }

  return true;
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

    selectedPlayer: null,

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
   SETUP
========================================================= */

export const linkLogic = {
  setup: ({ datasets, content, mode }) => {
    const resolvedContent = resolveLinkContent(content);

    if (!validateContent(resolvedContent)) {
      console.error("[linkLogic] Invalid Link content", resolvedContent);

      return {
        state: null,
        context: {},
      };
    }

    const targetPlayer = resolvedContent.targetPlayer;

    const linkedPlayers = resolvedContent.linkedPlayers;

    /* =======================================================
       MODES

       Configuración:
         attempts -> Normal
         time     -> Contrarreloj

       Estado interno:
         normal
         time

       Esto evita que "attempts" termine apareciendo
       como nombre de modo en la UI.
    ======================================================= */

    const isAttemptsMode = mode?.type === "attempts";

    const isTimeMode = mode?.type === "time";

    const maxAttempts = isAttemptsMode
      ? Math.max(1, Number(mode?.baseValue ?? 5))
      : null;

    const initialTime = isTimeMode
      ? Math.max(0, Number(mode?.baseValue ?? 60))
      : null;

    /*
     * IMPORTANTE:
     *
     * "attempts" es el type de configuración.
     * "normal" es el modo que guardamos en el estado.
     */
    const gameMode = isTimeMode ? "time" : "normal";

    return {
      state: {
        /* =================================================
           CONTENT
        ================================================= */

        targetPlayer,

        linkedPlayers,

        /* =================================================
           PROGRESS
        ================================================= */

        /*
         * La primera pista aparece desde el comienzo.
         */
        revealedClues: 1,

        attempts: 0,

        maxAttempts,

        /* =================================================
           INPUT
        ================================================= */

        input: "",

        selectedPlayer: null,

        isValidSelection: false,

        /* =================================================
           FEEDBACK
        ================================================= */

        lastAttempt: null,

        /* =================================================
           GAME MODE
        ================================================= */

        timeLeft: initialTime,

        initialTime,

        /*
         * normal -> 5 intentos
         * time   -> contrarreloj
         */
        gameMode,

        /* =================================================
           GAME STATE
        ================================================= */

        startedAt: now(),

        endedAt: null,

        gameOver: false,

        gameWon: false,

        isSubmitting: false,
      },

      context: {
        datasets,
      },
    };
  },

  /* =======================================================
     RESOLVER
  ======================================================= */

  resolver: ({ state, context, action, mode }) => {
    if (!state) {
      return null;
    }

    if (state.gameOver) {
      return null;
    }

    switch (action.type) {
      /* ===================================================
         SET INPUT
      =================================================== */

      case "SET_INPUT": {
        return {
          state: {
            ...state,

            input: action.payload || "",

            /*
             * Si el usuario modifica el texto después
             * de seleccionar un jugador, obligamos a
             * volver a seleccionar una opción válida.
             */
            selectedPlayer: null,

            isValidSelection: false,

            lastAttempt: null,
          },
        };
      }

      /* ===================================================
         SET PLAYER
      =================================================== */

      case "SET_PLAYER": {
        const player = action.payload;

        if (!player || !getId(player)) {
          return {
            state: {
              ...state,

              selectedPlayer: null,

              isValidSelection: false,
            },
          };
        }

        return {
          state: {
            ...state,

            selectedPlayer: player,

            input:
              player?.shortName ||
              player?.name ||
              player?.fullName ||
              state.input,

            isValidSelection: true,

            lastAttempt: null,
          },
        };
      }

      /* ===================================================
         VALID SELECTION
      =================================================== */

      case "SET_VALID_SELECTION": {
        return {
          state: {
            ...state,

            isValidSelection: Boolean(action.payload),
          },
        };
      }

      /* ===================================================
         CLEAR PLAYER
      =================================================== */

      case "CLEAR_PLAYER": {
        return {
          state: {
            ...state,

            selectedPlayer: null,

            isValidSelection: false,

            input: "",

            lastAttempt: null,
          },
        };
      }

      /* ===================================================
         SUBMIT
      =================================================== */

      case "SUBMIT": {
        const selectedPlayer = state.selectedPlayer;

        const selectedId = getId(selectedPlayer);

        if (!selectedId) {
          return null;
        }

        const targetId = getId(state.targetPlayer);

        if (!targetId) {
          return null;
        }

        const nextAttempts = Number(state.attempts || 0) + 1;

        /* =================================================
           CORRECT
        ================================================= */

        if (String(selectedId) === String(targetId)) {
          return createEndState(
            {
              ...state,

              attempts: nextAttempts,

              lastAttempt: {
                type: "CORRECT",
              },

              isValidSelection: false,
            },
            {
              win: true,

              timeLeft: state.timeLeft,
            },
          );
        }

        /* =================================================
           WRONG
        ================================================= */

        const currentClues = Math.min(
          5,
          Math.max(0, Number(state.revealedClues || 0)),
        );

        /*
         * Cada error revela una pista nueva.
         *
         * Máximo: 5.
         */
        const nextRevealedClues = Math.min(5, currentClues + 1);

        const nextState = {
          ...state,

          attempts: nextAttempts,

          revealedClues: nextRevealedClues,

          selectedPlayer: null,

          input: "",

          isValidSelection: false,

          lastAttempt: {
            type: "INCORRECT",
          },

          isSubmitting: false,
        };

        /* =================================================
           NORMAL — 5 INTENTOS
        ================================================= */

        if (
          mode?.type === "attempts" &&
          nextAttempts >= Number(state.maxAttempts || 5)
        ) {
          return createEndState(nextState, {
            win: false,

            timeLeft: nextState.timeLeft,
          });
        }

        /* =================================================
           TIME / CONTRARRELOJ
        ================================================= */

        /*
         * En Contrarreloj no existe límite de intentos.
         *
         * Puede seguir intentando incluso cuando
         * las 5 pistas ya fueron reveladas.
         */
        return {
          state: nextState,
        };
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

            lastAttempt: null,
          },
          {
            win: false,

            timeLeft: 0,
          },
        );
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
          return createEndState(
            {
              ...state,

              lastAttempt: null,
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

      /* ===================================================
         DEFAULT
      =================================================== */

      default:
        return null;
    }
  },
};
