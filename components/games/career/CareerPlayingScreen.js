"use client";

import { useCallback } from "react";

import PlayerAutocomplete from "@/components/player-autocomplete";

import GameModeIndicator from "@/components/GameModeIndicator";

import CareerTimeline from "./CareerTimeline";

export default function CareerPlayingScreen({
  game,
  cachedPlayers = [],

  /*

* SEARCH
  */
  useGlobalSearch = false,
  fetchPlayers,
}) {
  const state = game?.state;

  const mode = game?.mode;
  const dispatch = game?.dispatch;

  /*
   * FIX (react-hooks/rules-of-hooks): las callbacks se declaran
   * SIEMPRE, en el mismo orden en cada render. Cuando todavia
   * no hay estado (state null) usan valores seguros y no
   * despachan: los early returns quedan DESPUES de los hooks.
   */
  const {
    steps = [],
    revealed = [],
    input = "",
    selectedPlayer = null,
    isSubmitting = false,
    gameOver = false,
    isValidSelection = false,
  } = state ?? {};

  /* =========================================================
SORTED STEPS
=========================================================
Solo ordenamos para visualización.


 IMPORTANTE:
 Cada step conserva su `index` original generado por
 careerLogic, por lo que revealed/lastRevealedIndex
 siguen funcionando correctamente.


========================================================= */

  const sortedSteps = [...steps].sort((a, b) => {
    const aDate = a?.from ? new Date(a.from).getTime() : 0;
    const bDate = b?.from ? new Date(b.from).getTime() : 0;

    return aDate - bDate;
  });

  /* =========================================================
TIME END
========================================================= */

  const handleTimeEnd = useCallback(() => {
    if (gameOver) {
      return;
    }

    dispatch({
      type: "TIME_END",
    });
  }, [dispatch, gameOver]);

  /* =========================================================
INPUT
========================================================= */

  const handleInputChange = useCallback(
    (value) => {
      if (gameOver || isSubmitting) {
        return;
      }

      dispatch({
        type: "SET_INPUT",
        payload: value,
      });
    },
    [dispatch, gameOver, isSubmitting],
  );

  /* =========================================================
PLAYER SELECT
========================================================= */

  const handlePlayerSelect = useCallback(
    (player) => {
      if (gameOver || isSubmitting) {
        return;
      }

      dispatch({
        type: "SET_PLAYER",
        payload: player,
      });
    },
    [dispatch, gameOver, isSubmitting],
  );

  /* =========================================================
VALID SELECTION
========================================================= */

  const handleValidSelectionChange = useCallback(
    (valid) => {
      if (gameOver || isSubmitting) {
        return;
      }

      dispatch({
        type: "SET_VALID_SELECTION",
        payload: valid,
      });
    },
    [dispatch, gameOver, isSubmitting],
  );

  /* =========================================================
SUBMIT
========================================================= */

  const handleSubmit = useCallback(() => {
    if (gameOver || isSubmitting || !selectedPlayer) {
      return;
    }

    dispatch({
      type: "SUBMIT",
    });
  }, [dispatch, gameOver, isSubmitting, selectedPlayer]);

  /* ================= GUARDS (post-hooks) ================= */

  if (!state || !dispatch) {
    return null;
  }

  return (
    <div className="h-full flex flex-col lg:flex-row w-full bg-[var(--background)]">
      {/* =====================================================
TIMELINE
===================================================== */}

      <div
        className="
      h-[65%]
      lg:h-full
      lg:w-1/2
      flex
      items-center
      justify-center
      overflow-y-auto
      px-4
    "
      >
        <CareerTimeline
          steps={sortedSteps}
          revealed={revealed}
          lastRevealedIndex={state.lastRevealedIndex}
        />
      </div>

      {/* =====================================================
      RIGHT PANEL
  ===================================================== */}

      <div
        className="
      h-[35%]
      lg:w-1/2
      flex
      flex-col
      justify-center
      items-center
      p-6
      lg:h-full
      bg-[var(--panel-bg)]
    "
      >
        <div className="w-full max-w-md">
          {/* =================================================
          TITLE
      ================================================= */}

          <h3
            className="
          text-2xl
          lg:text-4xl
          font-bold
          text-center
          mb-4
          lg:mb-6
          text-[var(--panel-title)]
        "
          >
            ¿Quién es?
          </h3>

          {/* =================================================
          GAME MODE
      ================================================= */}

          <div className="flex justify-center mb-4 lg:mb-6">
            <GameModeIndicator
              mode={mode}
              lives={state.lives}
              startedAt={state.startedAt}
              timeLeft={state.timeLeft}
              onTimeEnd={handleTimeEnd}
            />
          </div>

          {/* =================================================
          INFO
      ================================================= */}

          <div className="text-center mb-4">
            <p className="text-sm lg:text-base text-[var(--panel-text)]">
              Adivina el jugador por su trayectoria
            </p>
          </div>

          {/* =================================================
          INPUT
      ================================================= */}

          <div
            className="
          space-y-4
          bg-[var(--panel-card-bg)]
          p-4
          rounded-xl
          shadow-lg
        "
          >
            <PlayerAutocomplete
              value={input}
              onChange={handleInputChange}
              cachedPlayers={cachedPlayers}
              disabled={gameOver || isSubmitting}
              autoFocus
              placeholder="Escribe el nombre del jugador..."
              onPlayerSelect={handlePlayerSelect}
              onSubmitTrigger={handleSubmit}
              onValidSelectionChange={handleValidSelectionChange}
              useGlobalSearch={useGlobalSearch}
              fetchPlayers={fetchPlayers}
            />

            <button
              type="button"
              onClick={handleSubmit}
              disabled={
                gameOver || isSubmitting || !selectedPlayer || !isValidSelection
              }
              className="
            w-full
            py-1.5
            md:py-2
            rounded-lg
            disabled:opacity-50
            disabled:cursor-not-allowed
            font-medium
            transition-colors
            hover:opacity-90
            text-xs
            md:text-base
            bg-[var(--panel-button-bg)]
            text-[var(--panel-button-text)]
          "
            >
              {isSubmitting ? "Validando..." : "Confirmar Respuesta"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
