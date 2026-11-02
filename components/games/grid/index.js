"use client";

import GridGameScreen, {
  PlayerTooltip,
  ConstraintLabel,
} from "@/components/screens/GridGameScreen";

import EndScreen from "@/components/screens/EndScreen";
import { TooltipProvider } from "@/components/ui/tooltip";

/* =========================================================
   HELPERS: IDENTIFICACIÓN Y POPULARIDAD
========================================================= */

function normalizeId(id) {
  if (id === null || id === undefined || id === "") return null;

  if (typeof id === "object") {
    return normalizeId(id._id ?? id.id ?? id.value ?? id.$oid ?? null);
  }

  return String(id).trim().toLowerCase();
}

function getPlayerId(player) {
  if (!player) return null;

  if (typeof player !== "object") {
    return normalizeId(player);
  }

  return normalizeId(player._id ?? player.id);
}

function getPlayerPopularity(player) {
  if (!player || typeof player !== "object") return null;

  const values = [
    player.probability,
    player.popularityProbability,
    player.popularityScore,
    player.popularity?.score,
    player.popularity,
  ];

  for (const value of values) {
    if (value === null || value === undefined || value === "") continue;

    const parsed = Number(value);

    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed;
    }
  }

  return null;
}

function getCellValidPlayers(cell) {
  if (!Array.isArray(cell?.validPlayers)) return [];

  const playersById = new Map();

  for (const item of cell.validPlayers) {
    if (!item) continue;

    const player = item.player || item;
    const id = getPlayerId(player);

    if (!id) continue;

    const previous = playersById.get(id);

    if (
      !previous ||
      (getPlayerPopularity(player) ?? -1) >
        (getPlayerPopularity(previous) ?? -1)
    ) {
      playersById.set(id, player);
    }
  }

  return [...playersById.values()].sort((a, b) => {
    const popularityA = getPlayerPopularity(a);
    const popularityB = getPlayerPopularity(b);

    if (popularityA === null && popularityB === null) {
      return String(getPlayerId(a)).localeCompare(String(getPlayerId(b)));
    }

    if (popularityA === null) return 1;
    if (popularityB === null) return -1;

    return (
      popularityB - popularityA ||
      String(getPlayerId(a)).localeCompare(String(getPlayerId(b)))
    );
  });
}

/* =========================================================
   FINAL REVIEW: DOS OPCIONES POR CASILLA
========================================================= */

function getCellReviewPlayers(cell) {
  const candidates = getCellValidPlayers(cell);
  const placedPlayer = cell?.player || null;

  // Si el usuario colocó un jugador, se conserva como principal.
  if (placedPlayer) {
    const placedId = getPlayerId(placedPlayer);

    const alternative =
      candidates.find((player) => getPlayerId(player) !== placedId) ||
      (cell?.alternativePlayer &&
      getPlayerId(cell.alternativePlayer) !== placedId
        ? cell.alternativePlayer
        : null) ||
      null;

    return {
      primaryPlayer: placedPlayer,
      alternativePlayer: alternative,
    };
  }

  // Casilla vacía: los dos jugadores más populares.
  if (candidates.length > 0) {
    const primaryPlayer = candidates[0];

    const alternativePlayer =
      candidates.find(
        (player) => getPlayerId(player) !== getPlayerId(primaryPlayer),
      ) ||
      (cell?.alternativePlayer &&
      getPlayerId(cell.alternativePlayer) !== getPlayerId(primaryPlayer)
        ? cell.alternativePlayer
        : null) ||
      null;

    return {
      primaryPlayer,
      alternativePlayer,
    };
  }

  // Fallback si no existe validPlayers.
  const primaryPlayer = cell?.reviewPlayer || cell?.solutionPlayer || null;

  const alternativePlayer =
    cell?.alternativePlayer &&
    getPlayerId(cell.alternativePlayer) !== getPlayerId(primaryPlayer)
      ? cell.alternativePlayer
      : null;

  return { primaryPlayer, alternativePlayer };
}

/* =========================================================
   PLAYING
========================================================= */

export function Playing({
  game,
  cachedPlayers = [],
  clubs = [],
  fetchPlayers,
  useGlobalSearch = false,
}) {
  const state = game?.state || {};

  return (
    <GridGameScreen
      state={state}
      mode={game?.mode}
      game={game}
      cachedPlayers={cachedPlayers}
      clubs={clubs}
      fetchPlayers={fetchPlayers}
      useGlobalSearch={useGlobalSearch}
    />
  );
}

/* =========================================================
   GRID PREVIEW
   Se conserva la estructura y dimensiones originales.
========================================================= */

function GridPreview({ state }) {
  if (!state?.grid || !state?.rows || !state?.cols) {
    return null;
  }

  return (
    <div
      className="grid gap-2"
      style={{
        gridTemplateColumns: "auto repeat(3, 80px)",
        gridTemplateRows: "auto repeat(3, 80px)",
      }}
    >
      <div />

      {state.cols.map((constraint, index) => (
        <ConstraintLabel key={`col-${index}`} constraint={constraint} />
      ))}

      {state.rows.map((rowConstraint, row) => (
        <div key={row} className="contents">
          <ConstraintLabel constraint={rowConstraint} />

          {(state.grid[row] || []).map((cell, col) => {
            const { primaryPlayer, alternativePlayer } =
              getCellReviewPlayers(cell);

            return (
              <Cell
                key={`${row}-${col}`}
                player={primaryPlayer}
                alternativePlayer={alternativePlayer}
                isUser={Boolean(cell?.player)}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

/* =========================================================
   PLAYER IMAGE
   Sin nombres ni etiquetas sobre la imagen.
========================================================= */

function PlayerImage({ player, className = "" }) {
  const name =
    player?.shortName || player?.fullName || player?.name || "Jugador";

  if (player?.profileImage) {
    return (
      <img
        src={player.profileImage}
        alt={name}
        className={className}
        loading="lazy"
        onError={(event) => {
          event.currentTarget.onerror = null;
          event.currentTarget.src = "/placeholder.svg";
        }}
      />
    );
  }

  return (
    <div
      className={`flex items-center justify-center bg-neutral-800 px-1 text-center text-white ${className}`}
    >
      <span className="line-clamp-3 break-words text-[9px] font-semibold leading-tight">
        {name}
      </span>
    </div>
  );
}

/* =========================================================
   PRIMARY PLAYER
   Imagen completa y tooltip original.
========================================================= */

function PrimaryPlayer({ player }) {
  if (!player) return null;

  return (
    <PlayerTooltip player={player}>
      <div className="absolute inset-0 overflow-hidden">
        <PlayerImage player={player} className="h-full w-full object-cover" />
      </div>
    </PlayerTooltip>
  );
}

/* =========================================================
   ALTERNATIVE PLAYER
   Miniatura superpuesta con tooltip del jugador.
========================================================= */

function AlternativePlayer({ player }) {
  if (!player) return null;

  return (
    <PlayerTooltip player={player}>
      <div
        className="
          absolute bottom-1 right-1 z-20
          h-[25px] w-[25px]
          overflow-hidden rounded-md
          border-2 border-white
          bg-neutral-900
          shadow-lg
          ring-1 ring-black/60
          transition-transform duration-150
          hover:z-30 hover:scale-125
        "
      >
        <PlayerImage player={player} className="h-full w-full object-cover" />
      </div>
    </PlayerTooltip>
  );
}

/* =========================================================
   CELL
   Mantiene el tamaño original: 64 × 64 px.
========================================================= */

function Cell({ player, alternativePlayer, isUser }) {
  const hasAlternative =
    Boolean(alternativePlayer) &&
    getPlayerId(alternativePlayer) !== getPlayerId(player);

  return (
    <div
      className={`
        relative
        w-16 h-16
        rounded-xl
        overflow-hidden
        border
        transition-all duration-200
        flex items-center justify-center
        ${
          isUser
            ? "border-green-500 bg-green-600"
            : "border-red-500 bg-neutral-800"
        }
      `}
    >
      {player ? (
        <PrimaryPlayer player={player} />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-neutral-800 text-xs text-white/30">
          —
        </div>
      )}

      {hasAlternative && <AlternativePlayer player={alternativePlayer} />}
    </div>
  );
}

/* =========================================================
   END
========================================================= */

export function End({ result, state, homeUrl }) {
  if (!state) return null;

  const total = 9;

  const completed =
    state.grid?.flat()?.filter((cell) => cell?.player).length || 0;

  const formatTime = (time = 0) => {
    const safeTime = Math.max(0, Number(time) || 0);
    const min = Math.floor(safeTime / 60);
    const sec = String(safeTime % 60).padStart(2, "0");

    return `${min}:${sec}`;
  };

  return (
    <TooltipProvider delayDuration={0}>
      <EndScreen
        result={result}
        homeUrl={homeUrl}
        left={
          <div className="w-full max-w-[320px]">
            <GridPreview state={state} />
          </div>
        }
        stats={[
          {
            label: "Progreso",
            value: `${completed} / ${total}`,
          },
          {
            label: "Errores",
            value: state.errors ?? 0,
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
        ]}
      />
    </TooltipProvider>
  );
}
