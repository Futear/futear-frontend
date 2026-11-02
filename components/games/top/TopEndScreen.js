"use client";

import EndScreen from "@/components/screens/EndScreen";
import { TopRow, TopTooltipProvider } from "./topShared";

/* =========================================
   TIME
========================================= */

function formatTime(seconds = 0) {
  const safeSeconds = Math.max(0, Math.floor(Number(seconds) || 0));

  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;

  return `${mins}:${String(secs).padStart(2, "0")}`;
}

/* =========================================
   TIMESTAMP
========================================= */

function getTimestamp(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const timestamp = new Date(value).getTime();

  return Number.isFinite(timestamp) ? timestamp : null;
}

/* =========================================
   ENTITY ID
========================================= */

function getEntryId(item) {
  const id =
    item?.entityId ||
    item?.answer?.entityId ||
    item?.answer?.entity?._id ||
    item?.entity?._id;

  return id !== null && id !== undefined && id !== "" ? String(id) : null;
}

/* =========================================
   SCREEN
========================================= */

export default function TopEndScreen({ result, state, homeUrl }) {
  if (!state) return null;

  const entries = Array.isArray(state.entries) ? state.entries : [];

  const solved = Array.isArray(state.solved) ? state.solved : [];

  const revealed = Array.isArray(state.revealed) ? state.revealed : [];

  /* =========================================
     VALID ENTRY IDS
  ========================================= */

  const entryIds = new Set(entries.map(getEntryId).filter(Boolean));

  /* =========================================
     SOLVED IDS
  ========================================= */

  const solvedIds = new Set(
    solved.map(getEntryId).filter((id) => id && entryIds.has(id)),
  );

  /* =========================================
     REVEALED IDS
  ========================================= */

  const revealedIds = new Set(revealed.map(getEntryId).filter(Boolean));

  /* =========================================
     PROGRESS
  ========================================= */

  const totalEntries = entryIds.size;
  const solvedCount = solvedIds.size;

  const progress = `${solvedCount} / ${totalEntries}`;

  /* =========================================
     ERRORS
  ========================================= */

  const attempts = Math.max(0, Number(state.attempts) || 0);

  // Los estados nuevos guardan los errores explícitamente.
  // El cálculo alternativo solo sirve para partidas antiguas
  // que todavía no tenían state.errors.
  const errors =
    state.errors !== undefined &&
    state.errors !== null &&
    Number.isFinite(Number(state.errors))
      ? Math.max(0, Number(state.errors))
      : Math.max(0, attempts - solvedCount);

  /* =========================================
     TIME
  ========================================= */

  const startedAt = getTimestamp(state.startedAt);
  const endedAt = getTimestamp(state.endedAt);

  let elapsedTime = 0;

  if (startedAt !== null && endedAt !== null) {
    elapsedTime = Math.max(0, Math.floor((endedAt - startedAt) / 1000));
  } else if (state.mode?.type === "time") {
    // Respaldo para estados antiguos que no tengan endedAt.
    const initialTime = Number(state.mode?.baseValue);
    const timeLeft = Number(state.timeLeft);

    if (Number.isFinite(initialTime) && Number.isFinite(timeLeft)) {
      elapsedTime = Math.max(0, Math.floor(initialTime - timeLeft));
    }
  }

  /* =========================================
     LIVES
  ========================================= */

  const isLivesMode = state.mode?.type === "lives";

  const remainingLives =
    typeof state.lives === "number" && Number.isFinite(state.lives)
      ? Math.max(0, state.lives)
      : 0;

  /* =========================================
     RENDER
  ========================================= */

  return (
    <TopTooltipProvider>
      <EndScreen
        result={result}
        homeUrl={homeUrl}
        mobilePanelHeight={55}
        subtitle={state.title}
        left={
          <div className="flex w-full items-center justify-center">
            <div className="w-full max-w-[560px] space-y-2">
              {entries.map((entry, index) => {
                const answer = entry?.answer || {
                  type: "entity",
                  entityType: entry?.entityType,
                  entityId: entry?.entityId,
                  entity: entry?.entity,
                };

                const entity = answer?.entity || entry?.entity || null;

                const entityId = getEntryId(entry);

                const normalizedEntityId = entityId ? String(entityId) : null;

                const isSolved =
                  !!normalizedEntityId && solvedIds.has(normalizedEntityId);

                const isRevealed =
                  !!normalizedEntityId && revealedIds.has(normalizedEntityId);

                // Al terminar, todas las respuestas son visibles.
                const showAnswer = true;

                const hints = Array.isArray(entry?.hints)
                  ? entry.hints.slice(0, 3)
                  : [];

                const reveals = Array.isArray(entry?.reveals)
                  ? entry.reveals
                  : [];

                const shouldShowInfo = isSolved || isRevealed || showAnswer;

                const rowEntry = {
                  ...entry,
                  entity,
                };

                return (
                  <TopRow
                    key={`${normalizedEntityId || "entry"}-${index}`}
                    entry={rowEntry}
                    visible={isSolved}
                    showAnswer={showAnswer}
                    rankingLabel={state.rankingLabel || ""}
                    reveals={shouldShowInfo ? reveals : []}
                    hints={hints}
                    entryId={`${normalizedEntityId || "entry"}-${index}`}
                    interactiveHints={false}
                  />
                );
              })}
            </div>
          </div>
        }
        stats={[
          {
            label: "Progreso",
            value: progress,
          },
          {
            label: "Errores",
            value: errors,
          },
          {
            label: "Tiempo",
            value: formatTime(elapsedTime),
          },
          {
            label: "Vidas",
            value: String(remainingLives),
            show: isLivesMode,
          },
        ]}
      />
    </TopTooltipProvider>
  );
}
