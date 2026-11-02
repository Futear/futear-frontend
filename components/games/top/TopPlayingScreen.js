"use client";

import GameModeIndicator from "@/components/GameModeIndicator";

import PlayerAutocomplete from "@/components/player-autocomplete";
import ClubAutocomplete from "@/components/club-autocomplete";
import NationalTeamAutocomplete from "@/components/nationalteam-autocomplete";
import CoachAutocomplete from "@/components/coach-autocomplete";

import { TopRow, TopTooltipProvider, normalize } from "./topShared";

/* =========================================
ENTITY HELPERS
========================================= */

function getEntityName(item) {
  return (
    item?.shortName ||
    item?.fullName ||
    item?.name ||
    item?.title ||
    item?.displayName ||
    item?.label ||
    ""
  );
}

function getEntityId(item) {
  return item?._id || item?.id || item?.entityId || null;
}

/* =========================================
GENERIC AUTOCOMPLETE
========================================= */

function GenericTopAutocomplete({
  value = "",
  disabled = false,
  autoFocus = false,
  placeholder = "Buscar...",
  fetchEntities,
  onChange,
  onSelect,
  onSubmitTrigger,
  onValidSelectionChange,
}) {
  const results = value && fetchEntities ? fetchEntities({ query: value }) : [];

  const handleChange = (event) => {
    const nextValue = event.target.value;

    onChange?.(nextValue);
    onValidSelectionChange?.(false);
  };

  const handleSelect = (entity) => {
    const name = getEntityName(entity);

    onChange?.(name);
    onSelect?.(entity);
    onValidSelectionChange?.(true);
  };

  const handleKeyDown = (event) => {
    if (event.key !== "Enter") {
      return;
    }

    event.preventDefault();

    if (results.length === 1) {
      handleSelect(results[0]);
      return;
    }

    onSubmitTrigger?.();
  };

  return (
    <div className="relative">
      {" "}
      <input
        type="text"
        value={value}
        disabled={disabled}
        autoFocus={autoFocus}
        placeholder={placeholder}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        className="
       w-full
       rounded-xl
       border
       border-[var(--panel-border)]
       bg-[var(--panel-input-bg)]
       px-4
       py-3
       text-sm
       text-[var(--panel-text)]
       outline-none
       transition
       focus:ring-2
       focus:ring-[var(--panel-button-bg)]
       disabled:opacity-50
     "
      />
      {!disabled && value && results.length > 0 && (
        <div
          className="
        absolute
        left-0
        right-0
        top-full
        z-50
        mt-1
        overflow-hidden
        rounded-xl
        border
        border-[var(--panel-border)]
        bg-[var(--panel-card-bg)]
        shadow-xl
      "
        >
          {results.map((entity, index) => {
            const id = getEntityId(entity);
            const name = getEntityName(entity);

            return (
              <button
                key={`${id || name}-${index}`}
                type="button"
                onMouseDown={(event) => {
                  event.preventDefault();
                  handleSelect(entity);
                }}
                className="
              flex
              w-full
              items-center
              px-4
              py-3
              text-left
              text-sm
              text-[var(--panel-text)]
              transition
              hover:bg-[var(--panel-button-bg)]
              hover:text-[var(--panel-button-text)]
            "
              >
                {name}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* =========================================
AUTOCOMPLETE
========================================= */

function TopAutocomplete({
  entityType,
  cachedPlayers = [],
  cachedClubs = [],
  cachedNationalTeams = [],
  cachedCoaches = [],
  cachedCompetitions = [],
  cachedShirts = [],

  useGlobalSearch = false,
  fetchPlayers,
  fetchCoaches,

  ...props
}) {
  switch (entityType) {
    /* =====================================
PLAYER
====================================== */

    case "player":
      return (
        <PlayerAutocomplete
          {...props}
          cachedPlayers={cachedPlayers}
          useGlobalSearch={useGlobalSearch}
          fetchPlayers={fetchPlayers}
        />
      );

    /* =====================================
   CLUB
====================================== */

    case "club":
      return <ClubAutocomplete {...props} cachedClubs={cachedClubs} />;

    /* =====================================
   NATIONAL TEAM
====================================== */

    case "nationalTeam":
      return (
        <NationalTeamAutocomplete
          {...props}
          cachedNationalTeams={cachedNationalTeams}
        />
      );

    /* =====================================
   COACH
====================================== */

    case "coach":
      return (
        <CoachAutocomplete
          {...props}
          cachedCoaches={cachedCoaches}
          useGlobalSearch={useGlobalSearch}
          fetchCoaches={fetchCoaches}
        />
      );

    /* =====================================
   COMPETITION
====================================== */

    case "competition":
      return (
        <GenericTopAutocomplete
          {...props}
          cachedEntities={cachedCompetitions}
        />
      );

    /* =====================================
   SHIRT
====================================== */

    case "shirt":
      return (
        <GenericTopAutocomplete {...props} cachedEntities={cachedShirts} />
      );

    /* =====================================
   FALLBACK
====================================== */

    default:
      return <GenericTopAutocomplete {...props} />;
  }
}

/* =========================================
SCREEN
========================================= */

export default function TopPlayingScreen({
  game,

  cachedPlayers = [],
  cachedClubs = [],
  cachedNationalTeams = [],
  cachedCoaches = [],

  cachedCompetitions = [],
  cachedShirts = [],

  useGlobalSearch = false,
  fetchPlayers,
  fetchCoaches,
}) {
  const state = game?.state;

  if (!state) {
    return null;
  }

  const {
    title,
    description,
    entityType,
    rankingLabel,
    entries = [],
    solved = [],
    input = "",
    selectedEntity = null,
    gameOver = false,
    completed = false,
    isValidSelection = false,
    lives = null,
    timeLeft = null,
    startedAt = null,
  } = state;

  const mode = game?.mode;
  const dispatch = game?.dispatch;

  if (!dispatch) {
    return null;
  }

  /* =========================================
ENTITY SOURCE
========================================= */

  const getEntitySource = () => {
    switch (entityType) {
      case "player":
        return cachedPlayers;

      case "club":
        return cachedClubs;

      case "nationalTeam":
        return cachedNationalTeams;

      case "coach":
        return cachedCoaches;

      case "competition":
        return cachedCompetitions;

      case "shirt":
        return cachedShirts;

      default:
        return [];
    }
  };

  /* =========================================
LOCAL FETCH
========================================= */

  const fetchEntities = ({ query }) => {
    if (!query) {
      return [];
    }

    const q = normalize(query);

    const source = getEntitySource();

    return source
      .filter((item) => {
        const name = normalize(getEntityName(item));

        return name.includes(q);
      })
      .slice(0, 8);
  };

  /* =========================================
SUBMIT
========================================= */

  const handleSubmit = () => {
    if (gameOver || !selectedEntity || !isValidSelection) {
      return;
    }

    dispatch({
      type: "SUBMIT",
    });
  };

  /* =========================================
PROGRESS
========================================= */

  const solvedCount = solved.length;
  const totalCount = entries.length;

  /* =========================================
PLACEHOLDER
========================================= */

  const placeholderEntity =
    entityType === "player"
      ? "jugador"
      : entityType === "club"
        ? "club"
        : entityType === "nationalTeam"
          ? "selección"
          : entityType === "coach"
            ? "entrenador"
            : entityType === "competition"
              ? "competición"
              : entityType === "shirt"
                ? "camiseta"
                : "respuesta";

  /* =========================================
RENDER
========================================= */

  return (
    <TopTooltipProvider>
      {" "}
      <div
        className="
       h-full
       bg-[var(--background)]
       flex
       flex-col
       lg:flex-row
       overflow-hidden
     "
      >
        {/* =====================================
LEFT
====================================== */}

        <div
          className="
        w-full
        lg:w-1/2
        h-full
        flex
        items-center
        justify-center
        px-3
        py-4
        overflow-hidden
      "
        >
          <div
            className="
          w-full
          flex
          items-center
          justify-center
        "
          >
            <div
              className="
            space-y-1.5
            w-full
            max-w-[560px]
          "
            >
              {entries.map((entry, index) => {
                const solvedEntry = solved.find(
                  (s) => String(s.entityId) === String(entry.entityId),
                );

                const visible = !!solvedEntry;

                const hints = Array.isArray(entry.hints)
                  ? entry.hints.slice(0, 3)
                  : [];

                const reveals = Array.isArray(entry.reveals)
                  ? entry.reveals
                  : [];

                return (
                  <TopRow
                    key={`${entry.entityId}-${index}`}
                    entry={entry}
                    visible={visible}
                    showAnswer={false}
                    rankingLabel={rankingLabel}
                    reveals={reveals}
                    hints={hints}
                    entryId={`${entry.entityId}-${index}`}
                    interactiveHints={true}
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* =====================================
        RIGHT
    ====================================== */}

        <div
          className="
        w-full
        lg:w-1/2
        bg-[var(--panel-bg)]
        flex
        items-center
        justify-center
        p-4
        lg:p-6
      "
        >
          <div
            className="
          w-full
          max-w-sm
        "
          >
            {/* =================================
            TITLE
        ================================== */}

            <div
              className="
            text-center
            mb-5
          "
            >
              <h1
                className="
              text-3xl
              lg:text-5xl
              font-black
              mb-3
              text-[var(--panel-title)]
              leading-none
            "
              >
                {title || "Top"}
              </h1>

              {description && (
                <p
                  className="text-sm"
                  style={{
                    color: "var(--panel-text)",
                  }}
                >
                  {description}
                </p>
              )}
            </div>

            {/* =================================
            MODE
        ================================== */}

            <div
              className="
            flex
            justify-center
            mb-5
          "
            >
              <GameModeIndicator
                mode={mode}
                lives={lives}
                startedAt={startedAt}
                timeLeft={timeLeft}
                onTimeEnd={() => {
                  dispatch({
                    type: "TIME_END",
                  });
                }}
              />
            </div>

            {/* =================================
            INPUT
        ================================== */}

            {!gameOver && (
              <div
                className="
              rounded-2xl
              p-4
              shadow-lg
              bg-[var(--panel-card-bg)]
            "
              >
                <div className="mb-3">
                  <TopAutocomplete
                    entityType={entityType}
                    value={input}
                    disabled={gameOver}
                    autoFocus={true}
                    placeholder={`Busca ${placeholderEntity}...`}
                    /* =========================
                   LOCAL FETCH
                ========================= */

                    fetchEntities={fetchEntities}
                    /* =========================
                   GLOBAL SEARCH
                ========================= */

                    useGlobalSearch={useGlobalSearch}
                    fetchPlayers={fetchPlayers}
                    fetchCoaches={fetchCoaches}
                    /* =========================
                   CACHED DATA
                ========================= */

                    cachedPlayers={cachedPlayers}
                    cachedClubs={cachedClubs}
                    cachedNationalTeams={cachedNationalTeams}
                    cachedCoaches={cachedCoaches}
                    cachedCompetitions={cachedCompetitions}
                    cachedShirts={cachedShirts}
                    /* =========================
                   CHANGE
                ========================= */

                    onChange={(value) =>
                      dispatch({
                        type: "SET_INPUT",
                        payload: value,
                      })
                    }
                    /* =========================
                   PLAYER
                ========================= */

                    onPlayerSelect={(player) =>
                      dispatch({
                        type: "SET_ENTITY",
                        payload: player,
                      })
                    }
                    /* =========================
                   CLUB
                ========================= */

                    onClubSelect={(club) =>
                      dispatch({
                        type: "SET_ENTITY",
                        payload: club,
                      })
                    }
                    /* =========================
                   NATIONAL TEAM
                ========================= */

                    onNationalTeamSelect={(team) =>
                      dispatch({
                        type: "SET_ENTITY",
                        payload: team,
                      })
                    }
                    /* =========================
                   COACH
                ========================= */

                    onCoachSelect={(coach) =>
                      dispatch({
                        type: "SET_ENTITY",
                        payload: coach,
                      })
                    }
                    /* =========================
                   GENERIC ENTITIES
                ========================= */

                    onSelect={(entity) =>
                      dispatch({
                        type: "SET_ENTITY",
                        payload: entity,
                      })
                    }
                    /* =========================
                   SUBMIT
                ========================= */

                    onSubmitTrigger={handleSubmit}
                    /* =========================
                   VALID SELECTION
                ========================= */

                    onValidSelectionChange={(valid) =>
                      dispatch({
                        type: "SET_VALID_SELECTION",
                        payload: valid,
                      })
                    }
                  />
                </div>

                <button
                  onClick={handleSubmit}
                  disabled={gameOver || !selectedEntity || !isValidSelection}
                  className="
                w-full
                py-2.5
                rounded-xl
                text-sm
                font-bold
                transition-all
                disabled:opacity-50
                disabled:cursor-not-allowed
                bg-[var(--panel-button-bg)]
                text-[var(--panel-button-text)]
              "
                >
                  Confirmar respuesta
                </button>
              </div>
            )}

            {/* =================================
            END
        ================================== */}

            {gameOver && (
              <div
                className="
              rounded-2xl
              p-5
              text-center
              shadow-lg
              bg-[var(--panel-card-bg)]
            "
              >
                <div
                  className="
                text-2xl
                font-black
                mb-2
              "
                  style={{
                    color: completed ? "var(--success)" : "var(--destructive)",
                  }}
                >
                  {completed ? "¡Completado!" : "Fin del juego"}
                </div>

                <p
                  className="text-sm"
                  style={{
                    color: "var(--panel-text)",
                  }}
                >
                  Adivinaste <span className="font-black">{solvedCount}</span>{" "}
                  de <span className="font-black">{totalCount}</span>{" "}
                  respuestas.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </TopTooltipProvider>
  );
}
