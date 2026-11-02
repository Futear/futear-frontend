"use client";

import { useCallback, useState } from "react";
import { Clock3, SkipForward, Trophy } from "lucide-react";

import GameModeIndicator from "@/components/GameModeIndicator";
import BingoGrid from "./BingoGrid";

function getPlayerName(player) {
  return player?.shortName || player?.name || player?.fullName || "Jugador";
}

function getInitials(name) {
  return String(name || "Jugador")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || "")
    .join("")
    .toUpperCase();
}

function PlayerAvatar({ player }) {
  const [imageFailed, setImageFailed] = useState(false);

  const name = getPlayerName(player);
  const image = player?.profileImage;

  return (
    <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[var(--secondary)] sm:h-20 sm:w-20">
      {image && !imageFailed ? (
        <img
          src={image}
          alt={name}
          draggable={false}
          className="absolute inset-0 h-full w-full object-cover"
          loading="eager"
          onError={() => setImageFailed(true)}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-lg font-black text-[var(--secondary-foreground)]">
          {getInitials(name)}
        </div>
      )}
    </div>
  );
}

export default function BingoPlayingScreen({ game }) {
  const state = game?.state;
  const dispatch = game?.dispatch;

  const board = Array.isArray(state?.board) ? state.board : [];
  const currentPlayer = state?.currentPlayer;

  const modeType =
    state?.modeType || game?.mode?.type || game?.mode?.key || "normal";

  const isTimed = modeType === "time";

  const isFinished =
    state?.status === "won" ||
    state?.status === "ended" ||
    state?.status === "lost" ||
    Boolean(state?.finishedAt) ||
    Boolean(state?.gameOver);

  const handlePlacePlayer = useCallback(
    (index) => {
      if (isFinished || !currentPlayer || !dispatch) return;

      dispatch({
        type: "PLACE_PLAYER",
        payload: { index },
      });
    },
    [dispatch, isFinished, currentPlayer],
  );

  const handleSkip = useCallback(() => {
    if (isFinished || !currentPlayer || !dispatch) return;

    dispatch({ type: "SKIP_PLAYER" });
  }, [dispatch, isFinished, currentPlayer]);

  const handleTimeEnd = useCallback(() => {
    if (isFinished || !dispatch) return;

    dispatch({ type: "TIME_END" });
  }, [dispatch, isFinished]);

  if (!state || !dispatch) {
    return null;
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-y-auto bg-[var(--background)] lg:flex-row lg:overflow-hidden">
      {/* TABLERO */}
      <section
        className={[
          "flex w-full flex-col items-center justify-center",
          "px-3 py-4 sm:px-5 sm:py-6 lg:w-1/2 lg:overflow-y-auto",
          "lg:px-6 lg:py-8",
        ].join(" ")}
      >
        <BingoGrid
          board={board}
          onCellClick={handlePlacePlayer}
          disabled={isFinished || !currentPlayer}
          showTooltips={false}
          lastAction={state.lastAction}
          lastActionIndex={state.lastActionIndex}
          feedbackVersion={(state.errors ?? 0) + (state.placedCount ?? 0)}
          className="w-full max-w-[400px]"
        />
      </section>

      {/* PANEL DE JUEGO */}
      <section
        className={[
          "flex w-full items-center justify-center",
          "bg-[var(--panel-bg)] px-3 py-5 sm:px-6 sm:py-8",
          "lg:w-1/2 lg:overflow-y-auto lg:px-8",
        ].join(" ")}
      >
        <div className="w-full max-w-md">
          <div className="mb-3 text-center sm:mb-5">
            <h2 className="text-xl font-black tracking-tight text-[var(--panel-title)] sm:text-2xl">
              ¿Dónde entra?
            </h2>

            <p className="mt-1 text-xs text-[var(--panel-text)] opacity-75 sm:text-sm">
              Encontrá una casilla que el jugador cumpla.
            </p>
          </div>

          <div className="mb-3 flex justify-center sm:mb-5">
            <GameModeIndicator
              mode={game.mode}
              lives={state.lives}
              startedAt={state.startedAt}
              timeLeft={state.timeLeft}
              onTimeEnd={handleTimeEnd}
            />
          </div>

          <div className="rounded-2xl border border-[color:color-mix(in_srgb,var(--panel-title)_12%,transparent)] bg-[var(--panel-card-bg)] p-3 shadow-sm sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-[var(--panel-text)] opacity-65 sm:text-xs">
                Jugador sorteado
              </span>

              <span className="text-xs font-semibold tabular-nums text-[var(--panel-text)] opacity-70">
                Saltados: {state.skips ?? state.skippedPlayers?.length ?? 0}
              </span>
            </div>

            {currentPlayer ? (
              <>
                <div className="flex items-center gap-3 sm:gap-4">
                  <PlayerAvatar player={currentPlayer} />

                  <div className="min-w-0 flex-1">
                    <h3 className="break-words text-base font-black leading-tight text-[var(--panel-title)] sm:text-xl">
                      {getPlayerName(currentPlayer)}
                    </h3>

                    <p className="mt-1 text-xs leading-relaxed text-[var(--panel-text)] opacity-75 sm:text-sm">
                      Elegí una casilla que cumpla sus condiciones.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSkip}
                  disabled={isFinished}
                  className={[
                    "mt-4 flex min-h-11 w-full items-center justify-center gap-2",
                    "rounded-xl border border-transparent",
                    "bg-[var(--panel-button-bg)] px-4 py-2.5",
                    "text-sm font-bold text-[var(--panel-button-text)]",
                    "transition-[opacity,transform] duration-200 hover:opacity-90",
                    "active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50",
                  ].join(" ")}
                >
                  <SkipForward size={17} />
                  Saltar jugador
                </button>
              </>
            ) : (
              <div className="py-5 text-center">
                <Trophy
                  size={28}
                  className="mx-auto mb-2 text-[var(--panel-text)] opacity-50"
                />

                <p className="font-bold text-[var(--panel-title)]">
                  No hay jugadores disponibles
                </p>

                <p className="mt-1 text-xs text-[var(--panel-text)] opacity-70">
                  No quedan candidatos para las casillas pendientes.
                </p>
              </div>
            )}
          </div>

          {isTimed && (
            <p className="mt-3 flex items-center justify-center gap-2 text-xs text-[var(--panel-text)] opacity-65">
              <Clock3 size={14} />
              Completá tantas casillas como puedas antes de que termine el
              tiempo.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
