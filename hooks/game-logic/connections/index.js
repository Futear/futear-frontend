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

  return value?._id || value?.id ? String(value._id || value.id) : null;
}

function normalizePlayer(player) {
  return player || null;
}

function shuffle(array) {
  const result = [...array];

  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));

    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
}

/* =========================================================
   CONTENT RESOLUTION
   ========================================================= */

function resolveConnectionsContent(content) {
  return (
    content?.connections ||
    content?.payload?.connections ||
    content?.payload?.payload?.connections ||
    content ||
    null
  );
}

/* =========================================================
   VALIDATE CONTENT
   ========================================================= */

function validateContent(content) {
  if (!content) {
    return false;
  }

  if (!Array.isArray(content.players)) {
    return false;
  }

  if (content.players.length !== 12) {
    return false;
  }

  if (!Array.isArray(content.groups)) {
    return false;
  }

  if (content.groups.length !== 3) {
    return false;
  }

  const allPlayerIds = content.players.map(getId).filter(Boolean);

  if (allPlayerIds.length !== 12) {
    return false;
  }

  const uniquePlayerIds = new Set(allPlayerIds);

  if (uniquePlayerIds.size !== 12) {
    return false;
  }

  const groupedIds = [];

  for (const group of content.groups) {
    if (!Array.isArray(group?.playerIds)) {
      return false;
    }

    if (group.playerIds.length !== 4) {
      return false;
    }

    for (const playerId of group.playerIds) {
      const id = getId(playerId);

      if (!id) {
        return false;
      }

      groupedIds.push(id);
    }
  }

  if (groupedIds.length !== 12) {
    return false;
  }

  const uniqueGroupedIds = new Set(groupedIds);

  if (uniqueGroupedIds.size !== 12) {
    return false;
  }

  for (const playerId of groupedIds) {
    if (!uniquePlayerIds.has(playerId)) {
      return false;
    }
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
   GET REVEALED PLAYER IDS
   ========================================================= */

function getRevealedPlayerIds(state) {
  const revealedGroups = Array.isArray(state?.revealedGroups)
    ? state.revealedGroups
    : [];

  const revealedPlayerIds = new Set();

  for (const groupIndex of revealedGroups) {
    const group = state?.groups?.[groupIndex];

    if (!group?.playerIds) {
      continue;
    }

    for (const playerId of group.playerIds) {
      const id = getId(playerId);

      if (id) {
        revealedPlayerIds.add(String(id));
      }
    }
  }

  return revealedPlayerIds;
}

/* =========================================================
   COUNT CORRECT PLAYERS

   Cuenta cuántos de los 4 seleccionados pertenecen al
   mismo grupo todavía no descubierto.

   A A A B -> 3 correctos
   A A B C -> 2 correctos
   A B C D -> 1 correcto
   ========================================================= */

function getCorrectCount(groups, selectedIds, revealedGroups = []) {
  if (!Array.isArray(groups) || selectedIds.length !== 4) {
    return 0;
  }

  const selected = new Set(selectedIds.map(getId).filter(Boolean).map(String));

  const revealed = new Set(Array.isArray(revealedGroups) ? revealedGroups : []);

  let maxCorrect = 0;

  for (let index = 0; index < groups.length; index++) {
    if (revealed.has(index)) {
      continue;
    }

    const groupIds = (groups[index]?.playerIds || [])
      .map(getId)
      .filter(Boolean)
      .map(String);

    if (groupIds.length !== 4) {
      continue;
    }

    let correct = 0;

    for (const playerId of groupIds) {
      if (selected.has(playerId)) {
        correct++;
      }
    }

    if (correct > maxCorrect) {
      maxCorrect = correct;
    }

    if (maxCorrect === 4) {
      break;
    }
  }

  return maxCorrect;
}

/* =========================================================
   FIND EXACT GROUP
   ========================================================= */

function findMatchingGroup(groups, selectedIds, revealedGroups = []) {
  if (!Array.isArray(groups) || selectedIds.length !== 4) {
    return null;
  }

  const selected = new Set(selectedIds.map(getId).filter(Boolean).map(String));

  const revealed = new Set(Array.isArray(revealedGroups) ? revealedGroups : []);

  for (let index = 0; index < groups.length; index++) {
    if (revealed.has(index)) {
      continue;
    }

    const group = groups[index];

    const groupIds = (group?.playerIds || [])
      .map(getId)
      .filter(Boolean)
      .map(String);

    if (groupIds.length !== 4) {
      continue;
    }

    if (groupIds.length !== selected.size) {
      continue;
    }

    const matches = groupIds.every((id) => selected.has(id));

    if (matches) {
      return index;
    }
  }

  return null;
}

/* =========================================================
   ATTEMPT FEEDBACK
   ========================================================= */

function createAttemptFeedback(correctCount) {
  if (correctCount === 4) {
    return {
      type: "CORRECT",
      correctCount: 4,
    };
  }

  if (correctCount === 3) {
    return {
      type: "THREE_CORRECT",
      correctCount: 3,
    };
  }

  return {
    type: "INCORRECT",
    correctCount,
  };
}

/* =========================================================
   SETUP
   ========================================================= */

export const connectionsLogic = {
  setup: ({ datasets, content, mode }) => {
    const resolvedContent = resolveConnectionsContent(content);

    if (!validateContent(resolvedContent)) {
      console.error(
        "[connectionsLogic] Invalid Connections content",
        resolvedContent,
      );

      return {
        state: null,
        context: {},
      };
    }

    const players = resolvedContent.players.map(normalizePlayer);

    const groups = resolvedContent.groups.map((group) => ({
      connection: group?.connection || "Conexión",

      explanation: group?.explanation || "",

      playerIds: group.playerIds.map(getId).filter(Boolean),
    }));

    /* =====================================================
       GAME MODE
       ===================================================== */

    const isLivesMode = mode?.type === "lives";

    const isTimeMode = mode?.type === "time";

    const initialLives = isLivesMode
      ? Math.max(0, Number(mode?.baseValue ?? 5))
      : null;

    const initialTime = isTimeMode
      ? Math.max(0, Number(mode?.baseValue ?? 120))
      : null;

    return {
      state: {
        /* ===============================================
           CONTENT
           =============================================== */

        players: shuffle(players),

        groups,

        /* ===============================================
           PROGRESS
           =============================================== */

        selectedPlayers: [],

        revealedGroups: [],

        /* ===============================================
           ATTEMPT FEEDBACK
           =============================================== */

        lastAttempt: null,

        /* ===============================================
           GAME MODE
           =============================================== */

        lives: initialLives,

        maxLives: initialLives,

        timeLeft: initialTime,

        initialTime,

        gameMode: mode?.type || "normal",

        /* ===============================================
           GAME STATE
           =============================================== */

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
         TOGGLE PLAYER
         =================================================== */

      case "TOGGLE_PLAYER": {
        const player = action.payload;

        const playerId = getId(player);

        if (!playerId) {
          return null;
        }

        const current = Array.isArray(state.selectedPlayers)
          ? state.selectedPlayers
          : [];

        const alreadySelected = current.some(
          (item) => String(getId(item)) === String(playerId),
        );

        /* ===============================================
           REMOVE
           =============================================== */

        if (alreadySelected) {
          return {
            state: {
              ...state,

              selectedPlayers: current.filter(
                (item) => String(getId(item)) !== String(playerId),
              ),

              /*
               * Al modificar la selección, el feedback
               * anterior deja de ser relevante.
               */
              lastAttempt: null,
            },
          };
        }

        /* ===============================================
           MAX 4
           =============================================== */

        if (current.length >= 4) {
          return null;
        }

        /* ===============================================
           ADD
           =============================================== */

        return {
          state: {
            ...state,

            selectedPlayers: [...current, player],

            /*
             * Al empezar a modificar la selección,
             * desaparece el feedback anterior.
             */
            lastAttempt: null,
          },
        };
      }

      /* ===================================================
         CLEAR SELECTION
         =================================================== */

      case "CLEAR_SELECTION":
        return {
          state: {
            ...state,

            selectedPlayers: [],

            lastAttempt: null,
          },
        };

      /* ===================================================
         SHUFFLE
         =================================================== */

      case "SHUFFLE": {
        const revealedPlayerIds = getRevealedPlayerIds(state);

        const availablePlayers = state.players.filter(
          (player) => !revealedPlayerIds.has(String(getId(player))),
        );

        const revealedPlayers = state.players.filter((player) =>
          revealedPlayerIds.has(String(getId(player))),
        );

        return {
          state: {
            ...state,

            players: [...revealedPlayers, ...shuffle(availablePlayers)],

            selectedPlayers: [],

            lastAttempt: null,
          },
        };
      }

      /* ===================================================
         SUBMIT
         =================================================== */

      case "SUBMIT": {
        const selectedPlayers = Array.isArray(state.selectedPlayers)
          ? state.selectedPlayers
          : [];

        if (selectedPlayers.length !== 4) {
          return null;
        }

        const selectedIds = selectedPlayers.map(getId).filter(Boolean);

        if (selectedIds.length !== 4) {
          return null;
        }

        /* ===============================================
           CHECK EXACT GROUP
           =============================================== */

        const matchingGroup = findMatchingGroup(
          state.groups,
          selectedIds,
          state.revealedGroups,
        );

        /* ===============================================
           CORRECT GROUP
           =============================================== */

        if (matchingGroup !== null) {
          const nextRevealedGroups = [...state.revealedGroups, matchingGroup];

          const correctFeedback = createAttemptFeedback(4);

          /* =============================================
             ALL 3 FOUND
             ============================================= */

          if (nextRevealedGroups.length >= 3) {
            return createEndState(
              {
                ...state,

                /*
                 * Cuando el grupo es correcto sí
                 * limpiamos la selección porque esos
                 * jugadores pasan al grupo revelado.
                 */
                selectedPlayers: [],

                revealedGroups: nextRevealedGroups,

                lastAttempt: correctFeedback,
              },
              {
                win: true,
                timeLeft: state.timeLeft,
              },
            );
          }

          /* =============================================
             GROUP FOUND - CONTINUE
             ============================================= */

          return {
            state: {
              ...state,

              /*
               * Correcto: estos jugadores ya no están
               * disponibles en la grilla, por lo que
               * limpiar la selección es correcto.
               */
              selectedPlayers: [],

              revealedGroups: nextRevealedGroups,

              lastAttempt: correctFeedback,

              isSubmitting: false,
            },
          };
        }

        /* ===============================================
           WRONG GROUP
           =============================================== */

        const correctCount = getCorrectCount(
          state.groups,
          selectedIds,
          state.revealedGroups,
        );

        const attemptFeedback = createAttemptFeedback(correctCount);

        /* ===============================================
           LIVES
           =============================================== */

        let nextLives = state.lives;

        if (mode?.type === "lives") {
          nextLives = Math.max(0, Number(state.lives ?? 0) - 1);
        }

        /*
         * IMPORTANTE:
         *
         * NO limpiamos selectedPlayers.
         *
         * Esto permite:
         *
         *   A A A B
         *        ↓
         *   3 correctos
         *        ↓
         *   deseleccionar B
         *        ↓
         *   seleccionar C
         *        ↓
         *   A A A C
         *
         * El usuario no tiene que volver a
         * seleccionar los otros 3 jugadores.
         */
        const nextState = {
          ...state,

          selectedPlayers,

          lives: nextLives,

          lastAttempt: attemptFeedback,

          isSubmitting: false,
        };

        /* ===============================================
           LOSE - LIVES
           =============================================== */

        if (mode?.type === "lives" && nextLives <= 0) {
          return createEndState(nextState, {
            win: false,
            timeLeft: nextState.timeLeft,
          });
        }

        /* ===============================================
           WRONG BUT CONTINUE

           La selección se mantiene.
           =============================================== */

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
