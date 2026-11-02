"use client";

import GameModeIndicator from "@/components/GameModeIndicator";
import ConnectionsGrid from "@/components/games/connections/ConnectionsGrid";

function AttemptFeedback({ show, type }) {
  return (
    <div
      className={[
        "w-full",
        "h-8 sm:h-[48px]",
        "mt-1 sm:mt-2",
        "flex items-center justify-center",
        "pointer-events-none",
      ].join(" ")}
    >
      <div
        className={[
          "min-h-[28px] sm:min-h-[34px]",
          "inline-flex",
          "items-center",
          "justify-center",
          "px-3 sm:px-4",
          "py-1.5 sm:py-2",
          "rounded-lg sm:rounded-xl",
          "text-center",
          "font-bold",
          "text-xs sm:text-base",
          "leading-none",
          "shadow-2xl",
          "transition-opacity duration-200",
          show ? "opacity-100" : "opacity-0",
          "bg-[var(--navbar-tooltip-bg)]",
          "text-[var(--navbar-tooltip-text)]",
          "border-0",
          "ring-0",
        ].join(" ")}
      >
        {type === "three"
          ? "3 correctos"
          : type === "correct"
            ? "¡Grupo correcto!"
            : "Incorrecto"}
      </div>
    </div>
  );
}

export default function ConnectionsPlayingScreen({ game }) {
  const state = game?.state;
  const dispatch = game?.dispatch;

  if (!state || !dispatch) {
    return null;
  }

  const {
    players = [],
    selectedPlayers = [],
    revealedGroups = [],
    gameOver = false,
    gameWon = false,
    isSubmitting = false,
    lastAttempt = null,
  } = state;

  const mode = game?.mode;

  /* =======================================================
     REVEALED GROUP INDEXES
  ======================================================= */

  const revealedGroupIndexes = Array.isArray(revealedGroups)
    ? revealedGroups
    : [];

  /* =======================================================
     REVEALED PLAYER IDS
  ======================================================= */

  const revealedPlayerIds = new Set();

  revealedGroupIndexes.forEach((groupIndex) => {
    const group = state.groups?.[groupIndex];

    if (!group?.playerIds) {
      return;
    }

    group.playerIds.forEach((playerId) => {
      revealedPlayerIds.add(String(playerId));
    });
  });

  /* =======================================================
     REMAINING PLAYERS
  ======================================================= */

  const remainingPlayers = players.filter((player) => {
    const playerId = player?._id || player?.id || null;

    if (!playerId) {
      return false;
    }

    return !revealedPlayerIds.has(String(playerId));
  });

  /* =======================================================
     SELECTED IDS
  ======================================================= */

  const selectedIds = new Set(
    selectedPlayers
      .map((player) => player?._id || player?.id || null)
      .filter(Boolean)
      .map(String),
  );

  /* =======================================================
     ATTEMPT FEEDBACK
  ======================================================= */

  const hasAttemptFeedback =
    !!lastAttempt && Number.isFinite(Number(lastAttempt.correctCount));

  const attemptCorrectCount = hasAttemptFeedback
    ? Number(lastAttempt.correctCount)
    : null;

  const showThreeCorrect = hasAttemptFeedback && attemptCorrectCount === 3;

  const showCorrect = hasAttemptFeedback && attemptCorrectCount === 4;

  const showIncorrect = hasAttemptFeedback && attemptCorrectCount < 3;

  let feedbackType = null;

  if (showThreeCorrect) {
    feedbackType = "three";
  } else if (showCorrect) {
    feedbackType = "correct";
  } else if (showIncorrect) {
    feedbackType = "incorrect";
  }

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
     PLAYER SELECT
  ======================================================= */

  const handlePlayerClick = (player) => {
    if (gameOver || isSubmitting) {
      return;
    }

    const id = player?._id || player?.id || null;

    if (!id) {
      return;
    }

    dispatch({
      type: "TOGGLE_PLAYER",
      payload: player,
    });
  };

  /* =======================================================
     SUBMIT
  ======================================================= */

  const handleSubmit = () => {
    if (gameOver || isSubmitting || selectedPlayers.length !== 4) {
      return;
    }

    dispatch({
      type: "SUBMIT",
    });
  };

  /* =======================================================
     SHUFFLE
  ======================================================= */

  const handleShuffle = () => {
    if (gameOver || isSubmitting) {
      return;
    }

    dispatch({
      type: "SHUFFLE",
    });
  };

  /* =======================================================
     RENDER
  ======================================================= */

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
      {/* LEFT PANEL — BOARD */}

      <div
        className={[
          "w-full lg:w-1/2",
          "h-[58%] lg:h-full",
          "flex flex-col",
          "items-center justify-center",
          "overflow-hidden",
          "px-2 sm:px-5 lg:px-6",
          "py-2 sm:py-4 lg:py-6",
        ].join(" ")}
      >
        <ConnectionsGrid
          players={players}
          groups={state.groups || []}
          revealedGroupIndexes={revealedGroupIndexes}
          remainingPlayers={remainingPlayers}
          selectedIds={selectedIds}
          onPlayerClick={handlePlayerClick}
          disabled={gameOver || isSubmitting}
          showAllGroups={false}
          animateReveals
        />
      </div>

      {/* RIGHT PANEL — CONTROLS */}

      <div
        className={[
          "w-full lg:w-1/2",
          "h-[42%] lg:h-full",
          "bg-[var(--panel-bg)]",
          "flex items-center justify-center",
          "overflow-y-auto",
          "overflow-x-hidden",
          "px-3 sm:px-6",
          "py-2 sm:py-4 lg:p-8",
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
          {/* TITLE */}

          <h1
            className={[
              "mb-1 sm:mb-3",
              "text-lg sm:text-2xl lg:text-3xl",
              "font-black",
              "tracking-tight",
              "leading-tight",
              "text-center",
              "text-[var(--panel-title)]",
            ].join(" ")}
          >
            Encuentra las 3 conexiones
          </h1>

          {/* GAME MODE */}

          <div className="mb-1 sm:mb-2 scale-[0.88] sm:scale-100 origin-top">
            <GameModeIndicator
              mode={mode}
              lives={state.lives}
              startedAt={state.startedAt}
              timeLeft={state.timeLeft}
              onTimeEnd={handleTimeEnd}
            />
          </div>

          {!gameOver ? (
            <div className="w-full mt-1 sm:mt-4 flex flex-col gap-1.5 sm:gap-2">
              {/* CONFIRM GROUP */}

              <button
                type="button"
                onClick={handleSubmit}
                disabled={isSubmitting || selectedPlayers.length !== 4}
                className={[
                  "w-full",
                  "py-2 sm:py-3",
                  "rounded-lg sm:rounded-xl",
                  "text-xs sm:text-sm",
                  "font-bold",
                  "transition-all",
                  "bg-[var(--panel-button-bg)]",
                  "text-[var(--panel-button-text)]",
                  "disabled:opacity-50",
                  "disabled:cursor-not-allowed",
                  "hover:opacity-90",
                  "active:scale-[0.98]",
                  "focus:outline-none",
                  "focus-visible:ring-2",
                  "focus-visible:ring-[var(--panel-button-bg)]",
                  "focus-visible:ring-offset-2",
                  "focus-visible:ring-offset-[var(--panel-bg)]",
                ].join(" ")}
              >
                {isSubmitting
                  ? "Comprobando..."
                  : selectedPlayers.length === 4
                    ? "Confirmar grupo"
                    : `Selecciona ${4 - selectedPlayers.length} más`}
              </button>

              {/* SHUFFLE */}

              <button
                type="button"
                onClick={handleShuffle}
                disabled={isSubmitting}
                className={[
                  "w-full",
                  "py-1.5 sm:py-2.5",
                  "rounded-lg sm:rounded-xl",
                  "text-xs sm:text-sm",
                  "font-semibold",
                  "transition-all",
                  "bg-[var(--panel-card-bg)]",
                  "text-[var(--panel-title)]",
                  "border",
                  "border-[color:color-mix(in_srgb,var(--panel-title)_15%,transparent)]",
                  "shadow-sm",
                  "disabled:opacity-50",
                  "disabled:cursor-not-allowed",
                  "hover:bg-[var(--panel-button-bg)]",
                  "hover:text-[var(--panel-button-text)]",
                  "hover:border-[var(--panel-button-bg)]",
                  "active:scale-[0.98]",
                  "focus:outline-none",
                  "focus-visible:ring-2",
                  "focus-visible:ring-[var(--panel-button-bg)]",
                  "focus-visible:ring-offset-2",
                  "focus-visible:ring-offset-[var(--panel-bg)]",
                ].join(" ")}
              >
                Mezclar jugadores
              </button>

              {/* FEEDBACK */}

              <AttemptFeedback show={hasAttemptFeedback} type={feedbackType} />
            </div>
          ) : (
            /* END GAME */

            <div
              className={[
                "mt-2 sm:mt-4",
                "w-full",
                "rounded-xl sm:rounded-2xl",
                "p-3 sm:p-6",
                "text-center",
                "shadow-lg",
                "bg-[var(--panel-card-bg)]",
                "border",
                gameWon
                  ? "border-[color:color-mix(in_srgb,var(--success)_25%,transparent)]"
                  : "border-[color:color-mix(in_srgb,var(--destructive)_25%,transparent)]",
              ].join(" ")}
            >
              <div
                className={[
                  "text-xl sm:text-3xl",
                  "font-black",
                  gameWon
                    ? "text-[var(--success)]"
                    : "text-[var(--destructive)]",
                ].join(" ")}
              >
                {gameWon ? "¡Completado!" : "Fin del juego"}
              </div>

              <p className="mt-1 sm:mt-2 text-xs sm:text-sm text-[var(--panel-text)]">
                {gameWon
                  ? "Encontraste todas las conexiones."
                  : "Se terminó la partida."}
              </p>

              <div
                className={[
                  "mt-2 sm:mt-4",
                  "inline-flex",
                  "items-center",
                  "justify-center",
                  "rounded-lg sm:rounded-xl",
                  "px-3 sm:px-4",
                  "py-1.5 sm:py-2",
                  "bg-[var(--background)]",
                  "text-[var(--panel-title)]",
                  "text-xs sm:text-sm",
                  "font-bold",
                  "border",
                  "border-[color:color-mix(in_srgb,var(--panel-title)_12%,transparent)]",
                ].join(" ")}
              >
                Grupos encontrados: {revealedGroupIndexes.length}/3
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
