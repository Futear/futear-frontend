"use client";

import EndScreen from "@/components/screens/EndScreen";
import ConnectionsGrid from "@/components/games/connections/ConnectionsGrid";
import { now } from "@/lib/date/now";

/* =========================================================
HELPERS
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
SCREEN
========================================================= */

export default function ConnectionsEndScreen({ result, state, homeUrl }) {
  if (!state) {
    return null;
  }

  const {
    players = [],
    groups = [],
    gameWon = false,
    gameMode = "normal",
    lives,
    maxLives,
  } = state;

  const finalTime = getFinalTime(state);

  const finalResult = result || {
    win: Boolean(gameWon),
    gameData: state,
  };

  return (
    <EndScreen
      result={finalResult}
      homeUrl={homeUrl}
      mobilePanelHeight={55}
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
            "px-2 sm:px-5 lg:px-6",
            "py-2 sm:py-4 lg:py-6",
            "overflow-hidden",
            "box-border",
          ].join(" ")}
        >
          {/* =================================================
SHARED CONNECTIONS BOARD


          EXACTAMENTE EL MISMO COMPONENTE QUE PLAYING.
          ================================================= */}

          <ConnectionsGrid
            players={players}
            groups={groups}
            showAllGroups
            animateReveals={false}
          />
        </div>
      }
      rightStats={
        <>
          {/* =================================================
          RESULT
          ================================================= */}

          <tr>
            <td className="py-2 font-semibold">Resultado</td>

            <td className="py-2 text-right">
              {gameWon ? "Victoria" : "Derrota"}
            </td>
          </tr>

          {/* =================================================
          GROUPS
          ================================================= */}

          <tr>
            <td className="py-2 font-semibold">Grupos encontrados</td>

            <td className="py-2 text-right">
              {state.revealedGroups?.length || 0}/3
            </td>
          </tr>

          {/* =================================================
          GAME MODE
          ================================================= */}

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

          {/* =================================================
          LIVES
          ================================================= */}

          {gameMode === "lives" && typeof lives === "number" && (
            <tr>
              <td className="py-2 font-semibold">Vidas restantes</td>

              <td className="py-2 text-right">
                {lives}
                {typeof maxLives === "number" ? `/${maxLives}` : ""}
              </td>
            </tr>
          )}

          {/* =================================================
          TIME
          ================================================= */}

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
