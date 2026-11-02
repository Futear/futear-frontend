"use client";

import { useCallback } from "react";

import TeamGameScreen from "@/components/screens/TeamGameScreen";
import TeamField from "@/components/screens/TeamField";
import EndScreen from "@/components/screens/EndScreen";

/* =========================
   🎮 PLAYING
========================= */

export function Playing({
  game,
  gameDefinition,

  cachedPlayers = [],
  cachedCoaches = [],

  /* SEARCH */
  useGlobalSearch = false,
  fetchPlayers,
  fetchCoaches,

  context,
}) {
  const state = game?.state || {};

  // El DT solo existe visualmente en el contexto de club.
  const hideCoach = context !== "club";

  const onPlayerSubmit = useCallback(
    (e) => {
      e?.preventDefault?.();

      return game.dispatch({
        type: "SUBMIT_PLAYER",
      });
    },
    [game],
  );

  const onPlayerInputChange = useCallback(
    (value) => {
      game.dispatch({
        type: "SET_INPUT",
        payload: value,
      });
    },
    [game],
  );

  const onPositionSelect = useCallback(
    (position) => {
      game.dispatch({
        type: "SELECT_POSITION",
        payload: position,
      });
    },
    [game],
  );

  const onConfirmPosition = useCallback(() => {
    game.dispatch({
      type: "CONFIRM_POSITION",
    });
  }, [game]);

  const onCoachInputChange = useCallback(
    (value) => {
      game.dispatch({
        type: "SET_COACH_INPUT",
        payload: value,
      });
    },
    [game],
  );

  const onCoachSubmit = useCallback(() => {
    game.dispatch({
      type: "SUBMIT_COACH",
    });
  }, [game]);

  const onPlayerSelect = useCallback(
    (player) => {
      game.dispatch({
        type: "SET_CURRENT_PLAYER",
        payload: player,
      });
    },
    [game],
  );

  return (
    <TeamGameScreen
      gameDefinition={gameDefinition}
      gameType={gameDefinition.gameType}
      mode={game.mode}
      startedAt={state.startedAt}
      lives={state.lives}
      errors={state.errors}
      timeLeft={state.timeLeft}
      formation={state.formation}
      positions={state.positions || []}
      currentTarget={state.currentTarget}
      usedTargets={state.usedTargets || []}
      usedPlayers={state.usedPlayers || []}
      playerInput={state.input || ""}
      onPlayerInputChange={onPlayerInputChange}
      onPlayerSubmit={onPlayerSubmit}
      currentPlayer={state.currentPlayer}
      availablePositions={state.availablePositions || []}
      selectedPosition={state.selectedPosition}
      onPositionSelect={onPositionSelect}
      onConfirmPosition={onConfirmPosition}
      gameOver={game?.phase === "end"}
      gameWon={game?.result?.win}
      cachedPlayers={cachedPlayers}
      cachedCoaches={cachedCoaches}
      positionErrorMessage={state.positionErrorMessage}
      onCoachInputChange={onCoachInputChange}
      onCoachSubmit={onCoachSubmit}
      coachInput={state.coachInput || ""}
      needsCoach={hideCoach ? false : state.needsCoach}
      coach={hideCoach ? null : state.coach}
      /* SEARCH */
      useGlobalSearch={useGlobalSearch}
      fetchPlayers={fetchPlayers}
      fetchCoaches={fetchCoaches}
      hideCoach={hideCoach}
      context={context}
      onPlayerSelect={onPlayerSelect}
      game={game}
    />
  );
}

/* =========================
   🏁 END
========================= */

export function End({ result, state, homeUrl, context }) {
  if (!state) return null;

  const possiblePlayers = state.possiblePlayersOnFail || [];
  const possibleCoaches = state.possibleCoachesOnFail || [];

  const total = state.positions?.length || 0;

  const completed =
    state.positions?.filter((position) => position.player).length || 0;

  // El DT solo se muestra en el contexto de club.
  const hideCoach = context !== "club";

  const formatTime = (time) => {
    if (time === null || time === undefined) return "—";

    const min = Math.floor(time / 60);
    const sec = String(time % 60).padStart(2, "0");

    return `${min}:${sec}`;
  };

  return (
    <EndScreen
      result={result}
      homeUrl={homeUrl}
      mobilePanelHeight={55}
      left={
        <div className="w-full max-w-[420px] h-[520px]">
          <TeamField
            formation={state.formation}
            positions={state.positions || []}
            coach={hideCoach ? null : state.coach}
            hideCoach={hideCoach}
          />
        </div>
      }
      stats={[
        {
          label: "Progreso",
          value: `${completed} / ${total}`,
        },
        {
          label: "Errores",
          value: state.errors,
        },
        {
          label: "Tiempo",
          value: formatTime(state.duration),
          show: state.duration !== undefined,
        },
        {
          label: "Vidas",
          value: state.lives,
          show: state.lives !== null && state.lives !== undefined,
        },
        {
          label: "Director técnico",
          value: state.coach ? "Sí" : "No",
          show: !hideCoach,
        },
      ]}
      extraContent={
        !result?.win && (
          <>
            {/* JUGADORES POSIBLES */}
            {possiblePlayers.length > 0 && (
              <div className="rounded-lg bg-[var(--secondary)] dark:bg-[var(--primary)] p-1.5 sm:p-2 mt-3 sm:mt-4 w-full">
                <h3 className="text-xs sm:text-base font-bold mb-1 sm:mb-2 text-white text-center">
                  Jugadores posibles
                </h3>

                <div className="flex gap-1.5 sm:gap-3 justify-center flex-wrap">
                  {possiblePlayers.map((player) => (
                    <div
                      key={player._id}
                      className="flex flex-col items-center"
                    >
                      <div className="relative w-6 h-6 sm:w-10 sm:h-10 mb-0.5 sm:mb-1">
                        {state.currentTarget?.logoUrl && (
                          <div className="absolute -top-1 -right-1 w-3 h-3 sm:w-5 sm:h-5 rounded-full border md:border-2 border-[var(--secondary)] bg-white z-10 p-0.5">
                            <img
                              src={state.currentTarget.logoUrl}
                              alt={state.currentTarget.name || "Escudo"}
                              className="object-contain w-full h-full"
                            />
                          </div>
                        )}

                        <div className="absolute inset-0 rounded-full overflow-hidden border border-[var(--secondary)] md:border-2">
                          {player.profileImage ? (
                            <img
                              src={player.profileImage}
                              alt={
                                player.fullName || player.shortName || "Jugador"
                              }
                              className="object-cover w-full h-full"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-gray-300 text-white text-[8px] sm:text-xs">
                              ?
                            </div>
                          )}
                        </div>
                      </div>

                      <span className="text-[9px] sm:text-xs font-semibold text-white text-center leading-tight">
                        {player.shortName || player.fullName}
                      </span>

                      {player.positions?.length > 0 && (
                        <div className="text-[8px] sm:text-xs text-white/80 text-center leading-tight">
                          {player.positions.join(", ")}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TÉCNICOS POSIBLES: SOLO EN CONTEXTO CLUB */}
            {!hideCoach && possibleCoaches.length > 0 && (
              <div className="rounded-lg bg-[var(--secondary)] dark:bg-[var(--primary)] p-1.5 sm:p-2 mt-3 sm:mt-4 w-full">
                <h3 className="text-xs sm:text-base font-bold mb-1 sm:mb-2 text-white text-center">
                  Técnicos posibles
                </h3>

                <div className="flex gap-1.5 sm:gap-3 justify-center flex-wrap">
                  {possibleCoaches.map((coach) => (
                    <div key={coach._id} className="flex flex-col items-center">
                      <div className="w-6 h-6 sm:w-10 sm:h-10 rounded-full overflow-hidden border border-[var(--secondary)] md:border-2">
                        {coach.profileImage ? (
                          <img
                            src={coach.profileImage}
                            alt={coach.fullName || coach.shortName || "Técnico"}
                            className="object-cover w-full h-full"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-gray-300 text-white text-[8px] sm:text-xs">
                            ?
                          </div>
                        )}
                      </div>

                      <span className="text-[9px] sm:text-xs font-semibold text-white text-center leading-tight">
                        {coach.shortName || coach.fullName}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )
      }
    />
  );
}
