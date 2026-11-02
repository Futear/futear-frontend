"use client";

import { useRef, useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";

import PlayerAutocomplete from "@/components/player-autocomplete";
import CoachAutocomplete from "@/components/coach-autocomplete";
import TeamField from "@/components/screens/TeamField";
import GameModeIndicator from "@/components/GameModeIndicator";

import { validateRelation } from "@/lib/relationValidator";

export default function TeamGameScreen(props) {
  const {
    gameType,
    formation,
    positions = [],
    coach,
    currentTarget,
    needsCoach,
    playerInput,
    coachInput,
    isSubmitting,
    gameOver,
    errorMessage,
    currentPlayer,
    availablePositions = [],
    selectedPosition,

    onPlayerInputChange,
    onCoachInputChange,
    onPlayerSubmit,
    onCoachSubmit,
    onPositionSelect,
    onPlayerSelect,
    onConfirmPosition,

    game,
    gameDefinition,
    mode,
    lives,
    startedAt,
    timeLeft,

    positionErrorMessage,

    cachedPlayers = [],
    cachedCoaches = [],

    // SEARCH
    useGlobalSearch = false,
    fetchPlayers,
    fetchCoaches,

    // CONTEXT
    context,
  } = props;

  const [isPlayerValid, setIsPlayerValid] = useState(false);
  const [isCoachValid, setIsCoachValid] = useState(false);

  const inputRef = useRef(null);

  const [autoFocus] = useState(true);

  // El DT solo se muestra en el contexto de clubes.
  // Esta misma condición controla la cancha y el formulario del DT.
  const showCoach = context === "club";

  // En otros contextos, el juego debe continuar con jugadores,
  // sin solicitar un DT en la interfaz.
  const showCoachSelector = showCoach && needsCoach;

  useEffect(() => {
    if (!positionErrorMessage) return;

    const timeout = setTimeout(() => {
      onPlayerInputChange?.("");
    }, 2500);

    return () => clearTimeout(timeout);
  }, [positionErrorMessage, onPlayerInputChange]);

  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
    }
  }, [autoFocus]);

  const getVacantPositions = () =>
    positions.filter((pos) => !pos.player).map((pos) => pos.position);

  const getTargetName = () =>
    currentTarget?.shortName || currentTarget?.name || "";

  const getTargetLogo = () => currentTarget?.logoUrl;

  const getTargetCountry = () =>
    gameType === "league"
      ? currentTarget?.country
      : currentTarget?.league?.country;

  const handlePlayerSelect = (player) => {
    if (!player) return;

    onPlayerSelect(player);
    setIsPlayerValid(true);
  };

  // La selección del DT se gestiona desde el engine/wrapper.
  const handleCoachSelect = () => {};

  const handleSubmitTrigger = () => {
    if (!isPlayerValid || isSubmitting) return;

    handleSubmit({
      preventDefault: () => {},
    });
  };

  const handleSubmitTriggerCoach = () => {
    if (!isCoachValid || isSubmitting) return;

    onCoachSubmit?.({
      preventDefault: () => {},
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!isPlayerValid || isSubmitting) return;

    const result = onPlayerSubmit();

    if (!result?.state?.pendingValidation) return;

    try {
      const { player, targetId, availablePositions } =
        result.state.pendingValidation;

      const valid = await validateRelation({
        type: "player-league",
        entityAId: player._id,
        entityBId: targetId,
        endpoint: `${process.env.NEXT_PUBLIC_BASE_URL}/api/relation/player-league`,
      });

      if (valid) {
        game.dispatch({
          type: "BACKEND_VALIDATION_SUCCESS",
          payload: {
            player,
            position: availablePositions[0],
          },
        });
      } else {
        game.dispatch({
          type: "BACKEND_VALIDATION_FAIL",
        });
      }
    } catch (err) {
      console.error("Error en la validación del backend:", err);
    }
  };

  if (!currentTarget && !gameOver) {
    return (
      <div className="h-full flex items-center justify-center bg-[var(--panel-bg)] text-[var(--panel-text)]">
        <div className="text-center">
          <AlertCircle className="h-12 w-12 mx-auto mb-4 text-[var(--error-icon)]" />

          <p className="mb-4">{errorMessage || "Error al cargar el juego"}</p>

          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-md hover:opacity-90 bg-[var(--panel-button-bg)] text-[var(--panel-button-text)]"
          >
            Volver al inicio
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-56px)] md:h-[calc(100vh-64px)] max-h-screen flex flex-col md:flex-row">
      {/* CAMPO */}

      <div className="w-full md:w-1/2 flex items-center justify-center relative h-[40%] md:h-full p-2 md:p-4">
        <TeamField
          formation={formation}
          positions={positions}
          coach={showCoach ? coach : null}
          hideCoach={!showCoach}
        />
      </div>

      {/* PANEL */}

      <div className="w-full md:w-1/2 flex flex-col justify-center items-center p-1 px-3 md:p-3 h-[60%] max-h-[60%] md:h-full md:max-h-full bg-[var(--panel-bg)]">
        <h3 className="hidden md:block text-xl md:text-2xl font-bold mb-1 md:mb-2 text-[var(--panel-title)]">
          {gameDefinition.presentation.title}
        </h3>

        {/* MODO DE JUEGO */}

        <div className="w-full max-w-md md:mb-2">
          <div className="flex justify-center gap-2 md:gap-4">
            <div className="flex items-center gap-2 md:gap-4 mb-2 md:mb-4">
              <GameModeIndicator
                mode={mode}
                lives={lives}
                startedAt={startedAt}
                timeLeft={timeLeft}
                onTimeEnd={() =>
                  game.dispatch({
                    type: "TIME_END",
                  })
                }
              />
            </div>
          </div>
        </div>

        <div className="w-full max-w-md">
          {/* OBJETIVO */}

          <div className="p-2 md:p-3 rounded-xl shadow-lg mb-2 md:mb-3 bg-[var(--panel-card-bg)]">
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 md:w-20 md:h-20 rounded-lg p-1 md:p-2 flex items-center justify-center mb-1 md:mb-2">
                {getTargetLogo() ? (
                  <img
                    src={getTargetLogo()}
                    alt={getTargetName()}
                    className="object-contain"
                    width={48}
                    height={48}
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <div className="w-8 h-8 md:w-14 md:h-14 bg-white rounded-full flex items-center justify-center">
                    <span className="text-sm md:text-base font-bold">
                      {getTargetName().substring(0, 2)}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-center gap-2 md:flex-col md:gap-0">
                <h2 className="text-sm md:text-lg font-bold text-[var(--panel-card-title)]">
                  {getTargetName()}
                </h2>

                <p
                  className="text-xs md:text-sm"
                  style={{
                    color: "var(--panel-card-text)",
                    opacity: 0.8,
                  }}
                >
                  {getTargetCountry()}
                </p>
              </div>

              <p
                className="text-xs md:text-sm mt-1"
                style={{
                  color: "var(--panel-card-text)",
                  opacity: 0.8,
                }}
              >
                {showCoachSelector
                  ? "Elige Director Técnico"
                  : `${getVacantPositions().length} posiciones restantes`}
              </p>
            </div>
          </div>

          {/* DIRECTOR TÉCNICO: SOLO CONTEXT CLUB */}

          {showCoachSelector ? (
            <div className="p-2 md:p-3 rounded-xl shadow-lg bg-[var(--panel-card-bg)]">
              <form onSubmit={onCoachSubmit}>
                <div className="mb-1 md:mb-3">
                  <CoachAutocomplete
                    value={coachInput}
                    onChange={onCoachInputChange}
                    onCoachSelect={handleCoachSelect}
                    placeholder={`Director Técnico para ${getTargetName()}...`}
                    disabled={isSubmitting}
                    onValidSelectionChange={setIsCoachValid}
                    onSubmitTrigger={handleSubmitTriggerCoach}
                    cachedCoaches={cachedCoaches}
                    useGlobalSearch={useGlobalSearch}
                    fetchCoaches={fetchCoaches}
                    autoFocus
                  />
                </div>

                <button
                  type="submit"
                  disabled={!isCoachValid || isSubmitting}
                  className="w-full py-1.5 md:py-2 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed font-medium transition-colors hover:opacity-90 text-xs md:text-base bg-[var(--panel-button-bg)] text-[var(--panel-button-text)]"
                >
                  {isSubmitting ? "Validando..." : "Agregar Director Técnico"}
                </button>
              </form>
            </div>
          ) : currentPlayer && availablePositions.length > 0 ? (
            /* SELECTOR DE POSICIÓN */

            <div className="w-full max-w-md mb-2 md:mb-3">
              <div className="p-2 md:p-3 rounded-xl shadow-lg bg-[var(--panel-card-bg)]">
                <h4 className="font-bold mb-1 md:mb-2 text-center text-xs md:text-sm text-[var(--panel-card-title)]">
                  {currentPlayer.shortName}:
                </h4>

                <div className="flex flex-wrap justify-center gap-1 md:gap-2 mb-1 md:mb-2">
                  {availablePositions.map((pos) => (
                    <label
                      key={pos}
                      className="flex items-center gap-1 px-2 py-0.5 md:px-3 md:py-1 rounded-lg cursor-pointer hover:opacity-90 transition-opacity bg-[var(--panel-button-bg)]"
                    >
                      <input
                        type="radio"
                        name="position"
                        value={pos}
                        checked={selectedPosition === pos}
                        onChange={() => onPositionSelect(pos)}
                        className="h-2.5 w-2.5 md:h-3 md:w-3"
                      />

                      <span className="text-xs md:text-sm font-bold text-[var(--panel-button-text)]">
                        {pos}
                      </span>
                    </label>
                  ))}
                </div>

                <button
                  ref={inputRef}
                  onClick={onConfirmPosition}
                  className="w-full py-1 rounded-lg hover:opacity-90 font-medium text-xs md:text-sm bg-[var(--panel-button-bg)] text-[var(--panel-button-text)] focus:outline-none focus-visible:outline-none focus-visible:ring-0"
                >
                  Confirmar
                </button>
              </div>
            </div>
          ) : (
            /* BUSCADOR DE JUGADORES */

            <div className="p-2 md:p-3 rounded-xl shadow-lg bg-[var(--panel-card-bg)]">
              <form onSubmit={handleSubmit}>
                <div className="mb-1 md:mb-3">
                  <PlayerAutocomplete
                    value={playerInput}
                    onChange={onPlayerInputChange}
                    onPlayerSelect={handlePlayerSelect}
                    placeholder={`Jugador para ${getTargetName()}...`}
                    disabled={isSubmitting}
                    onValidSelectionChange={setIsPlayerValid}
                    onSubmitTrigger={handleSubmitTrigger}
                    cachedPlayers={cachedPlayers}
                    useGlobalSearch={useGlobalSearch}
                    fetchPlayers={fetchPlayers}
                    autoFocus
                  />
                </div>

                <button
                  type="submit"
                  disabled={!isPlayerValid || isSubmitting}
                  className="w-full py-1.5 md:py-2 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed font-medium transition-colors hover:opacity-90 text-xs md:text-base bg-[var(--panel-button-bg)] text-[var(--panel-button-text)]"
                >
                  {isSubmitting ? "Validando..." : "Agregar Jugador"}
                </button>

                {positionErrorMessage && (
                  <div className="mt-3 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
                    <p className="text-red-800 dark:text-white text-sm font-medium">
                      {positionErrorMessage}
                    </p>
                  </div>
                )}
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
