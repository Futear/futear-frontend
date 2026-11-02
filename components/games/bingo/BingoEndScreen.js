"use client";

import { useMemo } from "react";

import EndScreen from "@/components/screens/EndScreen";
import BingoGrid from "./BingoGrid";

const TOTAL_CELLS = 9;

function formatTime(seconds = 0) {
  const safe = Math.max(0, Number(seconds) || 0);
  const minutes = Math.floor(safe / 60);
  const remaining = safe % 60;

  return `${minutes}:${String(remaining).padStart(2, "0")}`;
}

function getFinalDuration(state) {
  if (Number.isFinite(Number(state?.duration)) && state.duration != null) {
    return Math.max(0, Number(state.duration));
  }

  if (state?.startedAt && state?.finishedAt) {
    return Math.max(
      0,
      Math.floor((Number(state.finishedAt) - Number(state.startedAt)) / 1000),
    );
  }

  return 0;
}

export default function BingoEndScreen({
  result,
  state: stateProp,
  homeUrl = "/",
}) {
  const state = result?.gameData || stateProp;

  const board = Array.isArray(state?.board) ? state.board : [];

  const completed = board.filter((cell) => Boolean(cell?.player)).length;

  const won = Boolean(
    result?.win ||
    state?.status === "won" ||
    state?.gameWon ||
    completed === TOTAL_CELLS,
  );

  const duration = getFinalDuration(state);

  const modeType = state?.modeType || state?.gameMode || "normal";

  const skipped = useMemo(() => {
    if (Array.isArray(state?.skippedPlayers)) {
      return state.skippedPlayers.length;
    }

    return Number(state?.skips) || 0;
  }, [state?.skippedPlayers, state?.skips]);

  const finalResult = result || {
    win: won,
    gameData: state,
  };

  if (!state) {
    return null;
  }

  return (
    <EndScreen
      result={finalResult}
      homeUrl={homeUrl}
      mobilePanelHeight={55}
      left={
        <div
          className={[
            "flex h-full min-h-0 w-full flex-col",
            "items-center justify-center overflow-y-auto",
            "px-2 py-3 sm:px-5 sm:py-5 lg:px-6 lg:py-6",
          ].join(" ")}
        >
          <BingoGrid
            board={board}
            showTooltips={true}
            className="w-full max-w-[400px]"
          />
        </div>
      }
      rightStats={
        <>
          <tr>
            <td className="py-2 font-semibold">Resultado</td>
            <td className="py-2 text-right">
              {won ? "Victoria" : "Partida incompleta"}
            </td>
          </tr>

          <tr>
            <td className="py-2 font-semibold">Casillas</td>
            <td className="py-2 text-right">
              {completed}/{TOTAL_CELLS}
            </td>
          </tr>

          <tr>
            <td className="py-2 font-semibold">Pendientes</td>
            <td className="py-2 text-right">{TOTAL_CELLS - completed}</td>
          </tr>

          <tr>
            <td className="py-2 font-semibold">Jugadores saltados</td>
            <td className="py-2 text-right">{skipped}</td>
          </tr>

          {modeType === "time" && (
            <tr>
              <td className="py-2 font-semibold">Tiempo jugado</td>
              <td className="py-2 text-right">{formatTime(duration)}</td>
            </tr>
          )}
        </>
      }
    />
  );
}
