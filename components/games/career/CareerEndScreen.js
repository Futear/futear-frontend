"use client";

import EndScreen from "@/components/screens/EndScreen";
import CareerTimeline from "./CareerTimeline";
import { now } from "@/lib/date/now";

function getFinalTime(state) {
  if (!state) {
    return 0;
  }

  /*
   * =========================================================
   * TIME MODE
   * =========================================================
   *
   * En modo tiempo el juego tiene un límite explícito.
   *
   * Si terminó porque llegó a cero:
   *   timeLeft === 0
   *
   * Si ganó antes:
   *   calculamos cuánto tiempo transcurrió.
   *
   * No usamos simplemente now() siempre porque el resultado
   * puede renderizarse unos segundos después de que terminó
   * la partida.
   */
  if (state.gameMode === "time") {
    const initialTime = Number(state.initialTime);

    if (
      Number.isFinite(initialTime) &&
      Number.isFinite(Number(state.timeLeft))
    ) {
      return Math.max(0, initialTime - Number(state.timeLeft));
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

  /*
   * =========================================================
   * NORMAL / LIVES
   * =========================================================
   *
   * Para estos modos no existe contador de tiempo del juego.
   * Mostramos la duración real de la partida si tenemos
   * startedAt + endedAt.
   */
  if (state.startedAt && state.endedAt) {
    return Math.max(
      0,
      Math.floor((Number(state.endedAt) - Number(state.startedAt)) / 1000),
    );
  }

  /*
   * Fallback para estados viejos que todavía no tengan
   * endedAt.
   */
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

export default function CareerEndScreen({ result, state, homeUrl }) {
  if (!state) {
    return null;
  }

  const {
    player,
    steps = [],
    revealed = [],
    gameWon = false,
    gameMode = "normal",
    startedAt,
    endedAt,
    lives,
    maxLives,
    timeLeft,
    initialTime,
  } = state;

  /*
   * =========================================================
   * FINAL TIME
   * =========================================================
   */
  const finalTime = getFinalTime(state);

  /*
   * =========================================================
   * PLAYER DATA
   * =========================================================
   */
  const positions =
    player?.positions
      ?.map((p) => (typeof p === "string" ? p : p?.name))
      .filter(Boolean) || [];

  const nationalities =
    player?.nationalities || (player?.nationality ? [player.nationality] : []);

  const currentClub =
    player?.club?.name ||
    player?.currentClub?.name ||
    player?.team?.name ||
    null;

  const stats = player?.stats || {};

  /*
   * =========================================================
   * SAFE RESULT
   * =========================================================
   *
   * EndScreen sigue recibiendo el result original generado
   * por careerLogic.
   */
  const finalResult = result || {
    win: Boolean(gameWon),
    gameData: state,
  };

  return (
    <EndScreen
      result={finalResult}
      homeUrl={homeUrl}
      mobilePanelHeight={55}
      /*
       * =====================================================
       * LEFT
       * =====================================================
       */
      left={
        <div
          className="
            w-full
            h-full
            flex
            flex-col
            items-center
            justify-center
            gap-6
            px-4
            overflow-x-hidden
            overflow-y-visible
          "
        >
          {player?.profileImage && (
            <div
              className="
                w-24
                h-24
                lg:w-32
                lg:h-32
                rounded-full
                overflow-hidden
                border-2
                shrink-0
                shadow-xl
              "
              style={{
                borderColor: "var(--circle-border)",
              }}
            >
              <img
                src={player.profileImage}
                alt={
                  player.fullName ||
                  player.shortName ||
                  player.name ||
                  "Jugador"
                }
                className="w-full h-full object-cover"
                width={128}
                height={128}
                loading="lazy"
                decoding="async"
              />
            </div>
          )}

          <div
            className="
              w-full
              flex
              items-center
              justify-center
              overflow-x-auto
              overflow-y-visible
            "
          >
            <CareerTimeline steps={steps} revealed={revealed} showAll />
          </div>
        </div>
      }
      /*
       * =====================================================
       * RIGHT TABLE
       * =====================================================
       */
      rightStats={
        <>
          {/* ===============================================
              JUGADOR
              =============================================== */}
          <tr>
            <td className="py-2 font-semibold">Jugador</td>

            <td className="py-2 text-right">
              {player?.fullName || player?.shortName || player?.name || "-"}
            </td>
          </tr>

          {/* ===============================================
              NACIONALIDADES
              =============================================== */}
          {nationalities.length > 0 && (
            <tr>
              <td className="py-2 font-semibold">Nacionalidad</td>

              <td className="py-2 text-right">
                <div className="flex justify-end gap-1 flex-wrap">
                  {nationalities.map((n, i) => {
                    const name = typeof n === "string" ? n : n?.name;

                    const flag = typeof n === "object" ? n?.flagImage : null;

                    if (!name) {
                      return null;
                    }

                    return (
                      <div
                        key={`${name}-${i}`}
                        className="flex items-center gap-1"
                      >
                        {flag && (
                          <img
                            src={flag}
                            alt={name}
                            className="w-4 h-4 object-contain"
                          />
                        )}

                        <span>{name}</span>
                      </div>
                    );
                  })}
                </div>
              </td>
            </tr>
          )}

          {/* ===============================================
              POSICIONES
              =============================================== */}
          {positions.length > 0 && (
            <tr>
              <td className="py-2 font-semibold">Posición</td>

              <td className="py-2 text-right">{positions.join(", ")}</td>
            </tr>
          )}

          {/* ===============================================
              CLUB
              =============================================== */}
          {currentClub && (
            <tr>
              <td className="py-2 font-semibold">Club</td>

              <td className="py-2 text-right">{currentClub}</td>
            </tr>
          )}

          {/* ===============================================
              GOLES
              =============================================== */}
          {stats.goals !== undefined && stats.goals !== null && (
            <tr>
              <td className="py-2 font-semibold">Goles</td>

              <td className="py-2 text-right">{stats.goals}</td>
            </tr>
          )}

          {/* ===============================================
              PARTIDOS
              =============================================== */}
          {stats.appearances !== undefined && stats.appearances !== null && (
            <tr>
              <td className="py-2 font-semibold">Partidos</td>

              <td className="py-2 text-right">{stats.appearances}</td>
            </tr>
          )}

          {/* ===============================================
              ASISTENCIAS
              =============================================== */}
          {stats.assists !== undefined && stats.assists !== null && (
            <tr>
              <td className="py-2 font-semibold">Asistencias</td>

              <td className="py-2 text-right">{stats.assists}</td>
            </tr>
          )}

          {/* ===============================================
              MODO
              =============================================== */}
          {gameMode && gameMode !== "normal" && (
            <tr>
              <td className="py-2 font-semibold">Modo</td>

              <td className="py-2 text-right capitalize">
                {gameMode === "lives"
                  ? "Vidas"
                  : gameMode === "time"
                    ? "Tiempo"
                    : gameMode}
              </td>
            </tr>
          )}

          {/* ===============================================
              VIDAS
              =============================================== */}
          {gameMode === "lives" && typeof lives === "number" && (
            <tr>
              <td className="py-2 font-semibold">Vidas restantes</td>

              <td className="py-2 text-right">
                {lives}
                {typeof maxLives === "number" ? `/${maxLives}` : ""}
              </td>
            </tr>
          )}

          {/* ===============================================
              TIEMPO
              =============================================== */}
          {gameMode === "time" && (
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
