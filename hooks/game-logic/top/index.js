import { now } from "@/lib/date/now";

/* =========================================
   PAYLOAD
========================================= */

function getTopPayload(content) {
  if (!content) return {};
  return content.payload || content;
}

/* =========================================
   ENTITY
========================================= */

function normalizeEntity(value) {
  if (!value || value.type !== "entity") return null;

  const entityId = value.entityId || value.entity?._id || null;
  const entity = value.entity || null;

  return {
    type: "entity",
    entityType: value.entityType || null,
    entityId: entityId ? String(entityId) : null,
    entity: entity
      ? {
          ...entity,
          _id: entity._id
            ? String(entity._id)
            : entityId
              ? String(entityId)
              : null,
          shortName: entity.shortName || entity.fullName || entity.name || null,
          fullName: entity.fullName || null,
          name: entity.name || null,
          image:
            entity.image ||
            entity.profileImage ||
            entity.logo ||
            entity.logoUrl ||
            entity.shieldImage ||
            null,
        }
      : null,
  };
}

/* =========================================
   VALUE
========================================= */

function normalizeValue(value) {
  if (!value) return null;

  if (value.type === "entity") {
    return normalizeEntity(value);
  }

  return {
    type: value.type || "value",
    key: value.key || "",
    label:
      value.label !== undefined && value.label !== null
        ? String(value.label)
        : "",
    value:
      value.value !== undefined && value.value !== null ? value.value : null,
  };
}

/* =========================================
   PRIMARY VALUE
========================================= */

function normalizePrimaryValue(value) {
  if (!value) return null;

  return {
    type: value.type || "value",
    key: value.key || "",
    label:
      value.label !== undefined && value.label !== null
        ? String(value.label)
        : "",
    value:
      value.value !== undefined && value.value !== null ? value.value : null,
  };
}

/* =========================================
   ENTRY
========================================= */

function normalizeEntry(entry) {
  if (!entry) return null;

  const answer = normalizeEntity(entry.answer);

  if (!answer?.entityId) return null;

  return {
    position: Number(entry.position) || 0,
    answer,
    entityId: String(answer.entityId),
    entityType: answer.entityType || null,
    entity: answer.entity || null,
    primaryValue: normalizePrimaryValue(entry.primaryValue),
    hints: Array.isArray(entry.hints)
      ? entry.hints.map(normalizeValue).filter(Boolean).slice(0, 3)
      : [],
    reveals: Array.isArray(entry.reveals)
      ? entry.reveals.map(normalizeValue).filter(Boolean)
      : [],
  };
}

/* =========================================
   LEGACY ENTITY
========================================= */

function resolveLegacyEntity(entityEntry, entityType, datasets) {
  if (!entityEntry) return null;

  if (entityEntry.entity) return entityEntry.entity;

  const entityId = entityEntry.entityId;

  if (!entityId) return null;

  const id = String(entityId);

  switch (entityType) {
    case "player":
      return datasets?.players?.find((item) => String(item._id) === id) || null;

    case "club":
      return datasets?.clubs?.find((item) => String(item._id) === id) || null;

    case "competition":
      return (
        datasets?.competitions?.find((item) => String(item._id) === id) || null
      );

    case "nationalTeam":
      return (
        datasets?.nationalTeams?.find((item) => String(item._id) === id) || null
      );

    case "coach":
      return datasets?.coaches?.find((item) => String(item._id) === id) || null;

    default:
      return null;
  }
}

/* =========================================
   HYDRATE ENTRIES
========================================= */

function hydrateEntries(entries, entityType, datasets) {
  return (entries || [])
    .map((entry) => {
      // Nuevo contrato.
      if (entry?.answer?.type === "entity") {
        const normalized = normalizeEntry(entry);

        if (!normalized) return null;

        if (!normalized.entity) {
          normalized.entity = resolveLegacyEntity(
            entry.answer,
            normalized.entityType || entityType,
            datasets,
          );
        }

        if (normalized.entity && !normalized.answer.entity) {
          normalized.answer = {
            ...normalized.answer,
            entity: normalized.entity,
          };
        }

        normalized.entityType = normalized.entityType || entityType || null;

        return normalized;
      }

      // Contrato legacy.
      const entity =
        entry?.entity || resolveLegacyEntity(entry, entityType, datasets);

      if (!entity) return null;

      const entityId = entry?.entityId || entity?._id || null;

      if (!entityId) return null;

      const answer = {
        type: "entity",
        entityType,
        entityId: String(entityId),
        entity,
      };

      return {
        position: Number(entry?.position) || 0,
        answer,
        entityId: String(entityId),
        entityType,
        entity,
        primaryValue: entry?.primaryValue
          ? normalizePrimaryValue(entry.primaryValue)
          : entry?.value != null
            ? {
                type: "value",
                key: entry?.key || "",
                label: "",
                value: entry.value,
              }
            : null,
        hints: Array.isArray(entry?.hints)
          ? entry.hints.map(normalizeValue).filter(Boolean).slice(0, 3)
          : [],
        reveals: Array.isArray(entry?.reveals)
          ? entry.reveals.map(normalizeValue).filter(Boolean)
          : [],
      };
    })
    .filter(Boolean)
    .filter((entry) => entry.entityId)
    .sort((a, b) => a.position - b.position);
}

/* =========================================
   ANSWER REVEAL
========================================= */

function revealAll(entries = []) {
  return entries.map((entry) => ({
    entityId: String(entry.entityId),
    answer: entry.answer,
    entity: entry.entity,
    primaryValue: entry.primaryValue,
    reveals: entry.reveals,
  }));
}

/* =========================================
   END GAME
========================================= */

function createEndState(
  state,
  { win = false, completed = false, timeLeft = state.timeLeft } = {},
) {
  const endedAt = state.endedAt || now();

  const nextState = {
    ...state,
    timeLeft,
    gameOver: true,
    completed,
    revealed: revealAll(state.entries),
    endedAt,
    selectedEntity: null,
    input: "",
    isValidSelection: false,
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

/* =========================================
   LOGIC
========================================= */

export const topLogic = {
  /* =========================================
     SETUP
  ========================================= */

  setup: ({ datasets, content, mode }) => {
    const payload = getTopPayload(content);

    const rawEntries = Array.isArray(payload.entries) ? payload.entries : [];

    // No usar payload.answer.type como entityType:
    // en el contrato nuevo, ese valor suele ser "entity".
    const entityType =
      payload.answer?.entityType ||
      payload.entityType ||
      rawEntries.find((entry) => entry?.answer?.entityType)?.answer
        ?.entityType ||
      "player";

    const entries = hydrateEntries(rawEntries, entityType, datasets);

    const modeType = mode?.type || "normal";
    const baseValue = Number(mode?.baseValue);

    const safeBaseValue =
      Number.isFinite(baseValue) && baseValue >= 0 ? baseValue : null;

    const isLivesMode = modeType === "lives";
    const isTimeMode = modeType === "time";

    const initialLives = isLivesMode ? Math.max(0, safeBaseValue ?? 3) : null;

    const initialTime = isTimeMode ? Math.max(0, safeBaseValue ?? 60) : null;

    return {
      state: {
        started: true,
        gameOver: false,
        completed: false,
        startedAt: now(),
        endedAt: null,

        title: payload.title || "Top",
        description: payload.description || "",
        entityType,
        rankingType: payload.rankingType || "",
        rankingLabel:
          payload.rankingLabel || entries?.[0]?.primaryValue?.label || "",
        enabledHints: Array.isArray(payload.enabledHints)
          ? payload.enabledHints
          : [],

        entries,
        solved: [],
        revealed: [],

        input: "",
        selectedEntity: null,
        isValidSelection: false,

        // Contadores independientes: no deducir errores a partir
        // de intentos menos aciertos.
        attempts: 0,
        errors: 0,

        // Guardar el modo dentro del estado para la pantalla final.
        mode: {
          type: modeType,
          baseValue: safeBaseValue,
        },

        lives: initialLives,
        timeLeft: initialTime,
      },
      context: {},
    };
  },

  /* =========================================
     RESOLVER
  ========================================= */

  resolver: ({ state, action, mode }) => {
    if (!state || !action || state.gameOver) return null;

    const modeType = state.mode?.type || mode?.type || "normal";

    switch (action.type) {
      /* -------------------------------------
         INPUT
      ------------------------------------- */

      case "SET_INPUT":
        return {
          state: {
            ...state,
            input: action.payload || "",
            selectedEntity: null,
            isValidSelection: false,
          },
        };

      /* -------------------------------------
         ENTITY
      ------------------------------------- */

      case "SET_ENTITY":
        return {
          state: {
            ...state,
            selectedEntity: action.payload || null,
            input:
              action.payload?.shortName ||
              action.payload?.fullName ||
              action.payload?.name ||
              "",
            isValidSelection: !!action.payload,
          },
        };

      /* -------------------------------------
         VALID SELECTION
      ------------------------------------- */

      case "SET_VALID_SELECTION":
        return {
          state: {
            ...state,
            isValidSelection: !!action.payload,
          },
        };

      /* -------------------------------------
         TIME END
      ------------------------------------- */

      case "TIME_END":
        if (modeType !== "time") return null;

        return createEndState(state, {
          win: false,
          completed: false,
          timeLeft: 0,
        });

      /* -------------------------------------
         TIMER
      ------------------------------------- */

      case "TICK": {
        if (modeType !== "time") return null;

        const currentTime = Number(state.timeLeft);

        if (!Number.isFinite(currentTime)) return null;

        const nextTime = Math.max(0, currentTime - 1);

        if (nextTime <= 0) {
          return createEndState(state, {
            win: false,
            completed: false,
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

      /* -------------------------------------
         SUBMIT
      ------------------------------------- */

      case "SUBMIT": {
        const selected = state.selectedEntity;
        const selectedId = selected?._id;

        if (!selectedId) return null;

        const id = String(selectedId);

        // Si ya fue acertada, limpiar la selección sin sumar
        // intento, error ni descontar vidas.
        const alreadySolved = state.solved.some(
          (item) => String(item.entityId) === id,
        );

        if (alreadySolved) {
          return {
            state: {
              ...state,
              input: "",
              selectedEntity: null,
              isValidSelection: false,
            },
          };
        }

        const match = state.entries.find(
          (entry) => String(entry.entityId) === id,
        );

        /* ---------------------------------
           CORRECT
        --------------------------------- */

        if (match) {
          // Evitar duplicados incluso si el estado recibido
          // ya contiene una entrada con el mismo ID.
          const solvedIds = new Set(
            state.solved.map((item) => String(item.entityId)),
          );

          const solved = solvedIds.has(String(match.entityId))
            ? state.solved
            : [...state.solved, match];

          const completed =
            state.entries.length > 0 &&
            new Set(solved.map((item) => String(item.entityId))).size >=
              new Set(state.entries.map((item) => String(item.entityId))).size;

          const nextState = {
            ...state,
            solved,
            attempts: Math.max(0, Number(state.attempts) || 0) + 1,
            errors: Math.max(0, Number(state.errors) || 0),
            input: "",
            selectedEntity: null,
            isValidSelection: false,
            completed,
          };

          if (completed) {
            return createEndState(nextState, {
              win: true,
              completed: true,
              timeLeft: nextState.timeLeft,
            });
          }

          return { state: nextState };
        }

        /* ---------------------------------
           WRONG
        --------------------------------- */

        const attempts = Math.max(0, Number(state.attempts) || 0) + 1;
        const errors = Math.max(0, Number(state.errors) || 0) + 1;

        const lives =
          modeType === "lives"
            ? Math.max(0, Number(state.lives) - 1 || 0)
            : state.lives;

        const lost = modeType === "lives" && lives <= 0;

        const nextState = {
          ...state,
          attempts,
          errors,
          lives,
          input: "",
          selectedEntity: null,
          isValidSelection: false,
          completed: false,
        };

        if (lost) {
          return createEndState(nextState, {
            win: false,
            completed: false,
            timeLeft: nextState.timeLeft,
          });
        }

        return { state: nextState };
      }

      default:
        return null;
    }
  },
};
