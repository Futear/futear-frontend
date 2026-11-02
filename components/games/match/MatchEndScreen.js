"use client";

import EndScreen from "@/components/screens/EndScreen";

import MatchCard from "./MatchCard";
import MatchExtraClues from "./MatchExtraClues";

/* =========================================================
HELPERS
========================================================= */

function getName(value) {
  return (
    value?.shortName ||
    value?.name ||
    value?.fullName ||
    value?.title ||
    value?.entity?.shortName ||
    value?.entity?.name ||
    "—"
  );
}

function formatDate(value) {
  if (!value) return "—";

  const raw = String(value).slice(0, 10);

  if (/^\d{4}$/.test(raw)) {
    return raw;
  }

  const date = new Date(`${raw}T00:00:00`);

  if (Number.isNaN(date.getTime())) {
    return raw;
  }

  return date.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

/* =========================================================
GAME MODE
========================================================= */

function getGameMode(state) {
  const rawMode =
    state?.gameMode || state?.mode || state?.game?.mode || "lives";

  const normalized = String(rawMode).toLowerCase();

  if (normalized === "time" || normalized === "timed") {
    return "time";
  }

  if (
    normalized === "lives" ||
    normalized === "life" ||
    normalized === "vidas"
  ) {
    return "lives";
  }

  return "lives";
}

function getGameModeLabel(gameMode) {
  return gameMode === "time" ? "Tiempo" : "Vidas";
}

function getFinalTime(state, gameMode) {
  if (!state || gameMode !== "time") {
    return 0;
  }

  const initialTime = Number(state.initialTime);
  const timeLeft = Number(state.timeLeft);

  if (Number.isFinite(initialTime) && Number.isFinite(timeLeft)) {
    return Math.max(0, initialTime - timeLeft);
  }

  if (state.startedAt && state.endedAt) {
    const startedAt = Number(state.startedAt);
    const endedAt = Number(state.endedAt);

    if (Number.isFinite(startedAt) && Number.isFinite(endedAt)) {
      return Math.max(0, Math.floor((endedAt - startedAt) / 1000));
    }
  }

  return 0;
}

function formatTime(seconds = 0) {
  const safe = Math.max(0, Number(seconds) || 0);

  const min = Math.floor(safe / 60);
  const sec = String(safe % 60).padStart(2, "0");

  return `${min}:${sec}`;
}

/* =========================================================
MAIN
========================================================= */

export default function MatchEndScreen({ result, state, homeUrl }) {
  if (!state) {
    return null;
  }

  const match = state.match;

  const finalResult = result || {
    win: Boolean(state.gameWon),
    gameData: state,
  };

  const gameMode = getGameMode(state);
  const finalTime = getFinalTime(state, gameMode);

  return (
    <EndScreen
      result={finalResult}
      homeUrl={homeUrl}
      mobilePanelHeight={58}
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
            "gap-4",
            "px-3 sm:px-5 lg:px-6",
            "py-3 sm:py-5 lg:py-6",
            "overflow-x-hidden",
            "overflow-y-auto",
            "box-border",
          ].join(" ")}
        >
          {" "}
          <div className="w-full max-w-[760px] space-y-3">
            <MatchCard
              match={match}
              scope={state.scope}
              scopeSide={state.scopeSide}
              correctFields={{
                homeTeam: true,
                awayTeam: true,
                competition: true,
                stage: true,
                year: true,
                scopeScorers: true,
              }}
              revealAll
            />

            <MatchExtraClues
              clues={state.extraClues || []}
              revealedCount={(state.extraClues || []).length}
            />
          </div>
        </div>
      }
      rightStats={
        <>
          {/* =====================================
          COMPETITION
      ===================================== */}

          {match?.competition?.name && (
            <tr>
              <td className="py-2 font-semibold">Competición</td>

              <td className="py-2 text-right">{match.competition.name}</td>
            </tr>
          )}

          {/* =====================================
          STAGE
      ===================================== */}

          {match?.stage && (
            <tr>
              <td className="py-2 font-semibold">Instancia</td>

              <td className="py-2 text-right">{match.stage}</td>
            </tr>
          )}

          {/* =====================================
          DATE
      ===================================== */}

          {match?.date && (
            <tr>
              <td className="py-2 font-semibold">Fecha</td>

              <td className="py-2 text-right">{formatDate(match.date)}</td>
            </tr>
          )}

          {/* =====================================
          VENUE
      ===================================== */}

          {match?.venue?.name && (
            <tr>
              <td className="py-2 font-semibold">Estadio</td>

              <td className="py-2 text-right">{match.venue.name}</td>
            </tr>
          )}

          {/* =====================================
          REFEREE
      ===================================== */}

          {match?.referee?.name && (
            <tr>
              <td className="py-2 font-semibold">Árbitro</td>

              <td className="py-2 text-right">{match.referee.name}</td>
            </tr>
          )}

          {/* =====================================
          MANAGERS
      ===================================== */}

          {match?.managers?.length > 0 && (
            <tr>
              <td className="py-2 font-semibold">Técnicos</td>

              <td className="py-2 text-right">
                {match.managers
                  .map((manager) => getName(manager))
                  .filter((name) => name !== "—")
                  .join(" / ")}
              </td>
            </tr>
          )}

          {/* =====================================
          GAME MODE
      ===================================== */}

          <tr>
            <td className="py-2 font-semibold">Modo</td>
            <td className="py-2 text-right">{getGameModeLabel(gameMode)}</td>
          </tr>

          {/* =====================================
          LIVES
      ===================================== */}

          {gameMode === "lives" && (
            <tr>
              <td className="py-2 font-semibold">Vidas</td>

              <td className="py-2 text-right">
                {Math.max(0, Number(state.lives ?? 0))}
              </td>
            </tr>
          )}

          {/* =====================================
          TIME
      ===================================== */}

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
