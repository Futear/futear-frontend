"use client";

import EndScreen from "@/components/screens/EndScreen";
import LinkClues from "@/components/games/link/LinkClues";
import { now } from "@/lib/date/now";

/* =========================================================
   TIME HELPERS
========================================================= */

function getFinalTime(state) {
  if (!state) {
    return 0;
  }

  if (state.gameMode === "time") {
    const initialTime = Number(state.initialTime);
    const timeLeft = Number(state.timeLeft);

    if (Number.isFinite(initialTime) && Number.isFinite(timeLeft)) {
      return Math.max(0, initialTime - timeLeft);
    }

    if (state.startedAt && state.endedAt) {
      return Math.max(
        0,
        Math.floor((Number(state.endedAt) - Number(state.startedAt)) / 1000),
      );
    }

    if (state.startedAt) {
      return Math.max(0, Math.floor((now() - Number(state.startedAt)) / 1000));
    }

    return 0;
  }

  if (state.startedAt && state.endedAt) {
    return Math.max(
      0,
      Math.floor((Number(state.endedAt) - Number(state.startedAt)) / 1000),
    );
  }

  if (state.startedAt) {
    return Math.max(0, Math.floor((now() - Number(state.startedAt)) / 1000));
  }

  return 0;
}

function formatTime(seconds = 0) {
  const safeSeconds = Math.max(0, Number(seconds) || 0);

  const min = Math.floor(safeSeconds / 60);
  const sec = String(safeSeconds % 60).padStart(2, "0");

  return `${min}:${sec}`;
}

/* =========================================================
   PLAYER HELPERS
========================================================= */

function getPlayerName(player) {
  return player?.fullName || player?.shortName || player?.name || "Jugador";
}

function getPlayerPositions(player) {
  if (!Array.isArray(player?.positions)) {
    return [];
  }

  return player.positions
    .map((position) => {
      if (typeof position === "string") {
        return position;
      }

      return (
        position?.name || position?.shortName || position?.position || null
      );
    })
    .filter(Boolean);
}

function getPlayerNationalities(player) {
  if (!Array.isArray(player?.nationalities)) {
    return [];
  }

  return player.nationalities
    .map((nationality) => {
      if (typeof nationality === "string") {
        return {
          name: nationality,
          flagImage: null,
        };
      }

      return {
        name:
          nationality?.name ||
          nationality?.country ||
          nationality?.shortName ||
          null,

        flagImage:
          nationality?.flagImage ||
          nationality?.flag ||
          nationality?.flagUrl ||
          null,
      };
    })
    .filter((nationality) => Boolean(nationality?.name));
}

function getCurrentClub(player) {
  return (
    player?.currentClub?.shortName ||
    player?.currentClub?.name ||
    player?.club?.shortName ||
    player?.club?.name ||
    player?.team?.shortName ||
    player?.team?.name ||
    null
  );
}

/* =========================================================
   GAME MODE
========================================================= */

/**
 * El estado nuevo utiliza:
 *
 * normal -> 5 intentos
 * time   -> contrarreloj
 *
 * Se acepta "attempts" para compatibilidad con estados
 * anteriores que todavía pudieran existir.
 */
function getGameModeLabel(gameMode) {
  if (gameMode === "time") {
    return "Contrarreloj";
  }

  if (gameMode === "normal" || gameMode === "attempts") {
    return "Normal";
  }

  return gameMode || "Normal";
}

/* =========================================================
   SCREEN
========================================================= */

export default function LinkEndScreen({ result, state, homeUrl }) {
  if (!state) {
    return null;
  }

  const {
    linkedPlayers = [],
    targetPlayer = null,
    gameWon = false,

    /*
     * Nuevo valor:
     * normal
     *
     * Compatibilidad:
     * attempts
     */
    gameMode = "normal",

    lives,
    maxLives,
    attempts = 0,
  } = state;

  const finalTime = getFinalTime(state);

  /* =======================================================
     TARGET PLAYER
  ======================================================= */

  const resolvedTargetPlayer =
    targetPlayer || result?.gameData?.targetPlayer || null;

  const playerName = getPlayerName(resolvedTargetPlayer);

  const positions = getPlayerPositions(resolvedTargetPlayer);

  const nationalities = getPlayerNationalities(resolvedTargetPlayer);

  const currentClub = getCurrentClub(resolvedTargetPlayer);

  const stats = resolvedTargetPlayer?.stats || {};

  /* =======================================================
     RESULT
  ======================================================= */

  /*
   * EndScreen sigue recibiendo result porque puede utilizar
   * win/gameData para representar visualmente el resultado
   * general del juego.
   *
   * Lo que eliminamos es la fila "Resultado" de rightStats.
   */
  const finalResult = result || {
    win: Boolean(gameWon),
    gameData: state,
  };

  /* =======================================================
     MODE HELPERS
  ======================================================= */

  const isTimeMode = gameMode === "time";

  const isNormalMode =
    gameMode === "normal" || gameMode === "attempts" || !isTimeMode;

  return (
    <EndScreen
      result={finalResult}
      homeUrl={homeUrl}
      mobilePanelHeight={55}
      /* =====================================================
         LEFT
      ===================================================== */

      left={
        <div
          className={[
            "w-full",
            "h-full",
            "min-h-0",
            "flex",
            "flex-col",
            "items-center",
            "justify-center",
            "gap-5",
            "px-3 sm:px-5 lg:px-6",
            "py-3 sm:py-5 lg:py-6",
            "overflow-x-hidden",
            "overflow-y-auto",
            "box-border",
          ].join(" ")}
        >
          {/* =================================================
              PLAYER + CLUES

              LinkClues es el único componente que renderiza
              visualmente al jugador objetivo.
          ================================================= */}

          <div
            className={[
              "w-full",
              "flex",
              "items-center",
              "justify-center",
              "shrink-0",
            ].join(" ")}
          >
            <LinkClues
              players={linkedPlayers}
              revealedCount={5}
              revealedPlayer={resolvedTargetPlayer}
            />
          </div>
        </div>
      }
      /* =====================================================
         RIGHT — PLAYER DATA + GAME STATS
      ===================================================== */

      rightStats={
        <>
          {/* =================================================
              PLAYER
          ================================================= */}

          {resolvedTargetPlayer && (
            <>
              {/* =================================================
                  PLAYER NAME
              ================================================= */}

              <tr>
                <td className="py-2 font-semibold">Jugador</td>

                <td className="py-2 text-right">{playerName}</td>
              </tr>

              {/* =================================================
                  NATIONALITIES
              ================================================= */}

              {nationalities.length > 0 && (
                <tr>
                  <td className="py-2 font-semibold">Nacionalidad</td>

                  <td className="py-2 text-right">
                    <div className="flex justify-end gap-1 flex-wrap">
                      {nationalities.map((nationality, index) => (
                        <div
                          key={`${nationality.name}-${index}`}
                          className="flex items-center gap-1"
                        >
                          {nationality.flagImage && (
                            <img
                              src={nationality.flagImage}
                              alt={nationality.name}
                              className="w-4 h-4 object-contain"
                              loading="lazy"
                              decoding="async"
                            />
                          )}

                          <span>{nationality.name}</span>
                        </div>
                      ))}
                    </div>
                  </td>
                </tr>
              )}

              {/* =================================================
                  POSITIONS
              ================================================= */}

              {positions.length > 0 && (
                <tr>
                  <td className="py-2 font-semibold">Posición</td>

                  <td className="py-2 text-right">{positions.join(", ")}</td>
                </tr>
              )}

              {/* =================================================
                  CURRENT CLUB
              ================================================= */}

              {currentClub && (
                <tr>
                  <td className="py-2 font-semibold">Club</td>

                  <td className="py-2 text-right">{currentClub}</td>
                </tr>
              )}

              {/* =================================================
                  GOALS
              ================================================= */}

              {stats.goals !== undefined && stats.goals !== null && (
                <tr>
                  <td className="py-2 font-semibold">Goles</td>

                  <td className="py-2 text-right">{stats.goals}</td>
                </tr>
              )}

              {/* =================================================
                  APPEARANCES
              ================================================= */}

              {stats.appearances !== undefined &&
                stats.appearances !== null && (
                  <tr>
                    <td className="py-2 font-semibold">Partidos</td>

                    <td className="py-2 text-right">{stats.appearances}</td>
                  </tr>
                )}

              {/* =================================================
                  ASSISTS
              ================================================= */}

              {stats.assists !== undefined && stats.assists !== null && (
                <tr>
                  <td className="py-2 font-semibold">Asistencias</td>

                  <td className="py-2 text-right">{stats.assists}</td>
                </tr>
              )}
            </>
          )}

          {/* ===================================================
              MODE

              IMPORTANTE:
              Va antes de Intentos.
          =================================================== */}

          <tr>
            <td className="py-2 font-semibold">Modo</td>

            <td className="py-2 text-right">{getGameModeLabel(gameMode)}</td>
          </tr>

          {/* ===================================================
              ATTEMPTS

              En Normal mostramos X/5.
              En Contrarreloj mostramos los intentos realizados,
              sin límite.
          =================================================== */}

          {isNormalMode && (
            <tr>
              <td className="py-2 font-semibold">Intentos</td>

              <td className="py-2 text-right">{attempts}/5</td>
            </tr>
          )}

          {isTimeMode && (
            <tr>
              <td className="py-2 font-semibold">Intentos</td>

              <td className="py-2 text-right">{attempts}</td>
            </tr>
          )}

          {/* ===================================================
              LIVES

              Se mantiene por compatibilidad con el sistema
              general de modos.
          =================================================== */}

          {gameMode === "lives" && typeof lives === "number" && (
            <tr>
              <td className="py-2 font-semibold">Vidas restantes</td>

              <td className="py-2 text-right">
                {lives}

                {typeof maxLives === "number" ? `/${maxLives}` : ""}
              </td>
            </tr>
          )}

          {/* ===================================================
              TIME
          =================================================== */}

          {isTimeMode && (
            <tr>
              <td className="py-2 font-semibold">Tiempo</td>

              <td className="py-2 text-right">{formatTime(finalTime)}</td>
            </tr>
          )}
        </>
      }
    />
  );
}
