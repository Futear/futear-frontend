"use client";

import { useEffect, useState } from "react";
import { CheckCircle, XCircle } from "lucide-react";

import MatchCard from "./MatchCard";
import MatchGuessForm from "./MatchGuessForm";
import MatchExtraClues from "./MatchExtraClues";
import GameModeIndicator from "@/components/GameModeIndicator";

/* =========================================================
   CONSTANTS
========================================================= */

const PENDING_END_DELAY = 2000;
const NORMAL_FEEDBACK_DELAY = 650;

/* =========================================================
   HELPERS
========================================================= */

function getId(value) {
  if (!value) return null;

  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  return (
    value?._id ||
    value?.id ||
    value?.entityId ||
    value?.entity?._id ||
    value?.entity?.id ||
    value?.player?._id ||
    value?.player?.id ||
    null
  );
}

function getName(value) {
  if (!value) return "";

  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  return (
    value?.shortName ||
    value?.name ||
    value?.fullName ||
    value?.title ||
    value?.entity?.shortName ||
    value?.entity?.name ||
    value?.player?.shortName ||
    value?.player?.name ||
    ""
  );
}

function mergeEntities(...groups) {
  const result = [];
  const seen = new Set();

  groups
    .flat()
    .filter(Boolean)
    .forEach((entity) => {
      const id = getId(entity) || getName(entity);

      if (!id) {
        return;
      }

      const key = String(id);

      if (seen.has(key)) {
        return;
      }

      seen.add(key);
      result.push(entity);
    });

  return result;
}

function getEntityType(entity) {
  if (!entity) return null;

  const rawType =
    entity?.entityType ||
    entity?.type ||
    entity?.entity?.entityType ||
    entity?.entity?.type ||
    null;

  const type = String(rawType || "")
    .toLowerCase()
    .trim()
    .replace(/[-_]/g, "");

  if (type === "nationalteam" || type === "selection" || type === "seleccion") {
    return "nationalTeam";
  }

  if (type === "team" || type === "club" || type === "clubs") {
    return "club";
  }

  return rawType || null;
}

/* =========================================================
   COMPETITION TYPE
========================================================= */

function getCompetitionType(competition) {
  if (!competition) {
    return null;
  }

  const candidates = [
    competition?.competitionType,
    competition?.competition?.type,
    competition?.entity?.competitionType,
    competition?.entity?.type,
    competition?.entity?.competition?.type,
  ];

  for (const candidate of candidates) {
    const normalized = String(candidate || "")
      .toLowerCase()
      .trim();

    if (
      normalized === "league" ||
      normalized === "cup" ||
      normalized === "international" ||
      normalized === "award"
    ) {
      return normalized;
    }
  }

  return null;
}

/* =========================================================
   DATE DISPLAY
========================================================= */

function formatDate(value) {
  if (!value) {
    return "";
  }

  const raw = String(value).trim();

  const match = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);

  if (!match) {
    return raw;
  }

  const year = match[1];
  const month = String(match[2]).padStart(2, "0");
  const day = String(match[3]).padStart(2, "0");

  return `${day}/${month}/${year}`;
}

/* =========================================================
   MAIN
========================================================= */

export default function MatchPlayingScreen({
  game,
  cachedPlayers = [],
  cachedClubs = [],
  cachedTeams = [],
  cachedNationalTeams = [],
  cachedCompetitions = [],
}) {
  const [showFeedback, setShowFeedback] = useState(null);

  const state = game?.state;
  const dispatch = game?.dispatch;
  const mode = game?.mode;

  /* =======================================================
     FEEDBACK
  ======================================================= */

  useEffect(() => {
    const lastAttempt = state?.lastAttempt;

    if (!lastAttempt || state?.pendingEnd) {
      setShowFeedback(null);
      return;
    }

    if (lastAttempt.type !== "CORRECT" && lastAttempt.type !== "WRONG") {
      return;
    }

    const correct = lastAttempt.correct === true;

    setShowFeedback({
      correct,
      message: lastAttempt.message || (correct ? "Correcto" : "Incorrecto"),
    });

    const timeout = setTimeout(() => {
      setShowFeedback(null);
    }, NORMAL_FEEDBACK_DELAY);

    return () => {
      clearTimeout(timeout);
    };
  }, [state?.lastAttempt, state?.pendingEnd]);

  /* =======================================================
     FINALIZE PENDING END
  ======================================================= */

  useEffect(() => {
    if (!state?.pendingEnd || state?.gameOver || !dispatch) {
      return;
    }

    const timeout = setTimeout(() => {
      dispatch({
        type: "FINALIZE_PENDING_END",
      });
    }, PENDING_END_DELAY);

    return () => {
      clearTimeout(timeout);
    };
  }, [state?.pendingEnd, state?.gameOver, dispatch]);

  if (!state || !dispatch) {
    return null;
  }

  const {
    match,
    scope,
    scopeSide,
    questions = [],
    currentQuestionIndex = 0,
    selectedAnswer,
    selectedTeams = [],
    selectedScorers = [],
    correctFields = {},
    extraClues = [],
    revealedExtraClues = 0,
    gameOver,
    pendingEnd,
    timeLeft,
  } = state;

  if (!match) {
    return null;
  }

  const currentQuestion = questions[currentQuestionIndex];

  /* =======================================================
     TIME
  ======================================================= */

  const handleTimeEnd = () => {
    if (gameOver || pendingEnd) {
      return;
    }

    dispatch({
      type: "TIME_END",
    });
  };

  /* =======================================================
     SUBMIT
  ======================================================= */

  const handleSubmit = () => {
    if (gameOver || pendingEnd) {
      return;
    }

    dispatch({
      type: "SUBMIT",
    });
  };

  /* =======================================================
     TEAM TYPES
  ======================================================= */

  const homeType = getEntityType(match?.homeTeam);
  const awayType = getEntityType(match?.awayTeam);

  /* =======================================================
     CLUBS
  ======================================================= */

  const finalClubs = mergeEntities(
    cachedClubs,
    homeType === "club" ? [match.homeTeam] : [],
    awayType === "club" ? [match.awayTeam] : [],
  );

  /* =======================================================
     NATIONAL TEAMS
  ======================================================= */

  const finalNationalTeams = mergeEntities(
    cachedNationalTeams,
    homeType === "nationalTeam" ? [match.homeTeam] : [],
    awayType === "nationalTeam" ? [match.awayTeam] : [],
  );

  /* =======================================================
     COMPETITIONS
  ======================================================= */

  const competitionEntities = mergeEntities(
    cachedCompetitions,
    match?.competition,
  );

  const competition = match?.competition || null;
  const competitionType = getCompetitionType(competition);

  /* =======================================================
     PLAYERS
  ======================================================= */

  const matchPlayers = mergeEntities(
    match?.players?.home || [],
    match?.players?.away || [],
    ...(Array.isArray(match?.goals)
      ? match.goals.map((goal) => goal?.player)
      : []),
  );

  const playerEntities = mergeEntities(cachedPlayers, matchPlayers);

  /* =======================================================
     STAGE
  ======================================================= */

  const stageOptions = match?.stage ? [match.stage] : [];

  /* =======================================================
     CURRENT TEAM TYPE
  ======================================================= */

  let currentTeamType = null;

  const isTeamQuestion =
    currentQuestion?.type === "team" ||
    currentQuestion?.type === "opponent" ||
    currentQuestion?.type === "teams";

  if (isTeamQuestion) {
    if (currentQuestion.type === "team") {
      if (currentQuestion.key === "homeTeam") {
        currentTeamType = homeType;
      } else if (currentQuestion.key === "awayTeam") {
        currentTeamType = awayType;
      }
    }

    if (currentQuestion.type === "opponent") {
      currentTeamType = scopeSide === "home" ? awayType : homeType;
    }

    if (currentQuestion.type === "teams") {
      currentTeamType = homeType || awayType || null;
    }

    if (!currentTeamType) {
      if (scope === "nationalTeam") {
        currentTeamType = "nationalTeam";
      } else if (scope === "club") {
        currentTeamType = "club";
      }
    }
  }

  /* =======================================================
     DATE
  ======================================================= */

  const selectedDate =
    currentQuestion?.type === "year" && typeof selectedAnswer === "string"
      ? selectedAnswer
      : "";

  const pendingCorrectDate =
    pendingEnd?.correctDate ||
    state.correctDate ||
    state.lastAttempt?.correctDate ||
    match?.date ||
    null;

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <div className="flex h-full flex-col md:flex-row">
      {/* =================================================
          FEEDBACK TOAST
      ================================================= */}

      {showFeedback?.message && !pendingEnd && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="
              flex
              scale-110
              items-center
              gap-2
              rounded-xl
              px-4
              py-3
              text-sm
              shadow-lg
            "
            style={{
              backgroundColor: showFeedback.correct
                ? "var(--mol-feedback-correct-bg)"
                : "var(--mol-feedback-wrong-bg)",
              color: "var(--mol-feedback-text)",
            }}
          >
            {showFeedback.correct ? (
              <CheckCircle className="h-5 w-5" />
            ) : (
              <XCircle className="h-5 w-5" />
            )}

            {showFeedback.message}
          </div>
        </div>
      )}

      {/* =================================================
          LEFT
      ================================================= */}

      <div
        className="
          flex
          h-[45%]
          w-full
          items-center
          justify-center
          overflow-y-auto
          bg-[var(--background)]
          p-4
          md:h-full
          md:w-1/2
        "
      >
        <div className="w-full max-w-[760px] space-y-3">
          <MatchCard
            match={match}
            scope={scope}
            scopeSide={scopeSide}
            correctFields={correctFields}
            revealAll={gameOver || Boolean(pendingEnd)}
          />

          {extraClues.length > 0 && (
            <MatchExtraClues
              clues={extraClues}
              revealedCount={revealedExtraClues}
            />
          )}
        </div>
      </div>

      {/* =================================================
          RIGHT
      ================================================= */}

      <div
        className="
          flex
          h-[55%]
          w-full
          items-center
          justify-center
          overflow-y-auto
          bg-[var(--panel-bg)]
          p-4
          md:h-full
          md:w-1/2
        "
      >
        <div className="w-full max-w-lg">
          {/* =============================================
              GAME MODE
          ============================================= */}

          <div className="mb-4 flex justify-center">
            <GameModeIndicator
              mode={mode}
              lives={state.lives}
              attempts={state.attempts}
              maxAttempts={state.maxAttempts}
              startedAt={state.startedAt}
              timeLeft={timeLeft}
              onTimeEnd={handleTimeEnd}
            />
          </div>

          {/* =============================================
              MAIN CARD
          ============================================= */}

          <div className="rounded-3xl bg-[var(--panel-card-bg)] p-6 shadow-2xl">
            {/* =========================================
                QUESTION
            ========================================= */}

            <div className="mb-6 text-center">
              {!pendingEnd && !gameOver && (
                <p className="mt-2 text-lg text-[var(--panel-card-text)]">
                  {currentQuestion?.label}
                </p>
              )}
            </div>

            {/* =========================================
                INPUT
            ========================================= */}

            {!gameOver && !pendingEnd && (
              <MatchGuessForm
                question={currentQuestion}
                selectedAnswer={selectedAnswer}
                selectedTeams={selectedTeams}
                selectedScorers={selectedScorers}
                cachedClubs={finalClubs}
                cachedNationalTeams={finalNationalTeams}
                cachedPlayers={playerEntities}
                cachedCompetitions={competitionEntities}
                competition={competition}
                competitionType={competitionType}
                stageOptions={stageOptions}
                year={selectedDate}
                teamType={currentTeamType}
                disabled={gameOver || Boolean(pendingEnd)}
                correctFields={correctFields}
                onAnswerChange={(value) => {
                  dispatch({
                    type: "SET_ANSWER",
                    payload: value,
                  });
                }}
                onAddTeam={(team) => {
                  dispatch({
                    type: "ADD_TEAM",
                    payload: team,
                  });
                }}
                onRemoveTeam={(team) => {
                  dispatch({
                    type: "REMOVE_TEAM",
                    payload: team,
                  });
                }}
                onAddScorer={(player) => {
                  dispatch({
                    type: "ADD_SCORER",
                    payload: player,
                  });
                }}
                onRemoveScorer={(player) => {
                  dispatch({
                    type: "REMOVE_SCORER",
                    payload: player,
                  });
                }}
                onYearChange={(value) => {
                  dispatch({
                    type: "SET_ANSWER",
                    payload: value,
                  });
                }}
                onSubmit={handleSubmit}
              />
            )}

            {/* =========================================
                PENDING END
            ========================================= */}

            {pendingEnd && (
              <div className="text-center">
                <div className="text-2xl font-black text-[var(--destructive)] sm:text-3xl">
                  Fecha incorrecta
                </div>

                <p className="mt-3 text-base font-semibold text-[var(--success)] sm:text-lg">
                  El año que ingresaste es correcto.
                </p>

                {pendingCorrectDate && (
                  <p className="mt-2 text-sm leading-6 text-[var(--panel-card-text)]">
                    La fecha exacta era{" "}
                    <span className="font-bold">
                      {formatDate(pendingCorrectDate)}
                    </span>
                    .
                  </p>
                )}
              </div>
            )}

            {/* =========================================
                END
            ========================================= */}

            {gameOver && (
              <div className="text-center">
                <div
                  className={[
                    "text-2xl sm:text-3xl",
                    "font-black",
                    state.gameWon
                      ? "text-[var(--success)]"
                      : "text-[var(--destructive)]",
                  ].join(" ")}
                >
                  {state.gameWon
                    ? "¡Partido descubierto!"
                    : "Partido no descubierto"}
                </div>

                <p className="mt-2 text-sm text-[var(--panel-card-text)]">
                  {state.gameWon
                    ? "Encontraste correctamente todos los datos del partido."
                    : mode?.type === "time"
                      ? "Se terminó el tiempo."
                      : "Te quedaste sin vidas."}
                </p>
              </div>
            )}

            {/* =========================================
                STEP COUNTER
            ========================================= */}

            <div className="mt-6 text-center text-sm text-[var(--panel-card-text)] opacity-70">
              {gameOver || pendingEnd
                ? `Paso ${questions.length} de ${questions.length}`
                : `Paso ${currentQuestionIndex + 1} de ${questions.length}`}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
