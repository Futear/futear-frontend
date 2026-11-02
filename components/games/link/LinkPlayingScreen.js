"use client";

import PlayerAutocomplete from "@/components/player-autocomplete";
import GameModeIndicator from "@/components/GameModeIndicator";
import LinkClues from "@/components/games/link/LinkClues";

/* =========================================================
ATTEMPT FEEDBACK
========================================================= */

function AttemptFeedback({ show, type }) {
  const isCorrect = type === "CORRECT";

  return (
    <div
      className={[
        "w-full",
        "h-[42px]",
        "mt-2",
        "flex items-center justify-center",
        "pointer-events-none",
      ].join(" ")}
    >
      <div
        className={[
          "inline-flex",
          "items-center",
          "justify-center",
          "text-center",
          "font-bold",
          "text-sm sm:text-base",
          "leading-none",
          "transition-opacity duration-200",
          show ? "opacity-100" : "opacity-0",
          "text-[var(--panel-title)]",
        ].join(" ")}
      >
        {isCorrect ? "¡Correcto!" : "Incorrecto"}
      </div>
    </div>
  );
}

/* =========================================================
LINK PLAYING SCREEN
========================================================= */

export default function LinkPlayingScreen({
  game,
  cachedPlayers = [],
  useGlobalSearch = false,
  fetchPlayers,
}) {
  const state = game?.state;
  const dispatch = game?.dispatch;
  const mode = game?.mode;

  if (!state || !dispatch) {
    return null;
  }

  const {
    linkedPlayers = [],
    revealedClues = 1,
    input = "",
    selectedPlayer = null,
    isSubmitting = false,
    gameOver = false,
    isValidSelection = false,
    lastAttempt = null,
  } = state;

  /* =======================================================
  TIME
  ======================================================= */

  const handleTimeEnd = () => {
    if (gameOver) {
      return;
    }

    dispatch({
      type: "TIME_END",
    });
  };

  /* =======================================================
  SUBMIT
  ======================================================= */

  const handleSubmit = () => {
    if (gameOver || isSubmitting || !selectedPlayer || !isValidSelection) {
      return;
    }

    dispatch({
      type: "SUBMIT",
    });
  };

  /* =======================================================
  PLAYER SEARCH
  ======================================================= */

  const handleFetchPlayers = ({ query }) => {
    if (!query || gameOver || isSubmitting) {
      return [];
    }

    // En contextos globales, delegar la búsqueda al Worker/API.
    if (useGlobalSearch && typeof fetchPlayers === "function") {
      return fetchPlayers({ query });
    }

    // En contextos locales, buscar dentro de la caché disponible.
    const q = query.toLowerCase().trim();

    if (!q) {
      return [];
    }

    return cachedPlayers
      .filter((player) => {
        const shortName = player?.shortName?.toLowerCase() || "";
        const fullName = player?.fullName?.toLowerCase() || "";
        const name = player?.name?.toLowerCase() || "";

        return (
          shortName.includes(q) || fullName.includes(q) || name.includes(q)
        );
      })
      .slice(0, 8);
  };

  /* =======================================================
  FEEDBACK
  ======================================================= */

  const hasAttemptFeedback = Boolean(lastAttempt);

  return (
    <div
      className={[
        "h-full",
        "w-full",
        "bg-[var(--background)]",
        "flex flex-col lg:flex-row",
        "overflow-hidden",
      ].join(" ")}
    >
      {/* =========================================================
      LEFT — HIDDEN PLAYER + CLUES
      ========================================================= */}

      <div
        className={[
          "w-full lg:w-1/2",
          "h-[58%] lg:h-full",
          "flex flex-col",
          "items-center justify-center",
          "overflow-y-auto",
          "px-3 sm:px-5 lg:px-8",
          "py-4 sm:py-6",
        ].join(" ")}
      >
        <LinkClues players={linkedPlayers} revealedCount={revealedClues} />
      </div>

      {/* =========================================================
      RIGHT — ANSWER INPUT
      ========================================================= */}

      <div
        className={[
          "w-full lg:w-1/2",
          "h-[42%] lg:h-full",
          "bg-[var(--panel-bg)]",
          "flex items-center justify-center",
          "overflow-hidden",
          "px-4 sm:px-6",
          "py-4 lg:p-8",
        ].join(" ")}
      >
        <div
          className={[
            "w-full",
            "max-w-md",
            "flex flex-col",
            "items-center",
          ].join(" ")}
        >
          {/* GAME MODE */}

          <div className="mb-3 lg:mb-5">
            <GameModeIndicator
              mode={mode}
              startedAt={state.startedAt}
              timeLeft={state.timeLeft}
              onTimeEnd={handleTimeEnd}
            />
          </div>

          {!gameOver ? (
            <>
              {/* TITLE */}

              <div className="w-full text-center">
                <h3
                  className={[
                    "text-xl sm:text-2xl lg:text-3xl",
                    "font-black",
                    "text-[var(--panel-title)]",
                  ].join(" ")}
                >
                  ¿Quién es?
                </h3>
              </div>

              {/* INPUT CARD */}

              <div
                className={[
                  "mt-4",
                  "w-full",
                  "space-y-3",
                  "bg-[var(--panel-card-bg)]",
                  "p-4",
                  "rounded-xl",
                  "shadow-lg",
                ].join(" ")}
              >
                <PlayerAutocomplete
                  value={input}
                  onChange={(value) => {
                    if (gameOver || isSubmitting) {
                      return;
                    }

                    dispatch({
                      type: "SET_INPUT",
                      payload: value,
                    });
                  }}
                  cachedPlayers={cachedPlayers}
                  disabled={gameOver || isSubmitting}
                  autoFocus
                  placeholder="Escribe el nombre del jugador..."
                  onPlayerSelect={(player) => {
                    if (gameOver || isSubmitting) {
                      return;
                    }

                    dispatch({
                      type: "SET_PLAYER",
                      payload: player,
                    });
                  }}
                  onSubmitTrigger={handleSubmit}
                  onValidSelectionChange={(valid) => {
                    if (gameOver || isSubmitting) {
                      return;
                    }

                    dispatch({
                      type: "SET_VALID_SELECTION",
                      payload: valid,
                    });
                  }}
                  useGlobalSearch={useGlobalSearch}
                  fetchPlayers={handleFetchPlayers}
                />

                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={
                    gameOver ||
                    isSubmitting ||
                    !selectedPlayer ||
                    !isValidSelection
                  }
                  className={[
                    "w-full",
                    "py-2.5 md:py-3",
                    "rounded-lg",
                    "disabled:opacity-50",
                    "disabled:cursor-not-allowed",
                    "font-medium",
                    "transition-colors",
                    "hover:opacity-90",
                    "text-xs md:text-sm",
                    "bg-[var(--panel-button-bg)]",
                    "text-[var(--panel-button-text)]",
                  ].join(" ")}
                >
                  {isSubmitting ? "Validando..." : "Confirmar respuesta"}
                </button>
              </div>

              {/* ATTEMPT FEEDBACK */}

              <AttemptFeedback
                show={hasAttemptFeedback}
                type={lastAttempt?.type}
              />
            </>
          ) : (
            /* END */

            <div
              className={[
                "mt-4",
                "w-full",
                "rounded-2xl",
                "p-5 sm:p-6",
                "text-center",
                "bg-[var(--panel-card-bg)]",
              ].join(" ")}
            >
              <div
                className={[
                  "text-2xl sm:text-3xl",
                  "font-black",
                  state.gameWon
                    ? "text-[var(--success)]"
                    : "text-[var(--destructive)]",
                ].join(" ")}
              >
                {state.gameWon ? "¡Adivinaste!" : "Fin del juego"}
              </div>

              <p
                className={[
                  "mt-2",
                  "text-xs sm:text-sm",
                  "text-[var(--panel-text)]",
                ].join(" ")}
              >
                {state.gameWon
                  ? "Encontraste al jugador correcto."
                  : "No pudiste encontrar al jugador."}
              </p>

              <div
                className={[
                  "mt-4",
                  "text-sm",
                  "font-bold",
                  "text-[var(--panel-title)]",
                ].join(" ")}
              >
                Intentos: {state.attempts}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
