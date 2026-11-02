"use client";

import { useState } from "react";
import {
  Goal,
  HandHelping,
  Shield,
  Swords,
  Trophy,
  Flag,
  Globe2,
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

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

function getCategory(objective) {
  return objective?.category || objective?.type || "";
}

function getObjectiveDescription(objective) {
  if (!objective) return "Objetivo";

  const category = getCategory(objective);

  if (category === "stat") {
    const threshold =
      objective.threshold ??
      Number(String(objective.title || "").match(/\d+/)?.[0] || 0);

    const labels = {
      goals: "goles",
      assists: "asistencias",
      appearances: "partidos",
      matches: "partidos",
    };

    return `${threshold}+ ${labels[objective.stat] || "registros"}`;
  }

  if (category === "position") {
    return getPositionLabel(objective);
  }

  if (category === "continent") {
    return getContinentName(objective);
  }

  return (
    objective.title ||
    objective.name ||
    objective.entityName ||
    objective.description ||
    "Objetivo"
  );
}

function getObjectiveTooltip(objective) {
  return (
    objective?.title ||
    objective?.name ||
    objective?.entityName ||
    objective?.description ||
    "Objetivo"
  );
}

/**
 * Conserva las abreviaturas que ya vienen del backend.
 * Si el valor recibido es una descripción larga, utiliza
 * una equivalencia conocida como fallback.
 */
function getPositionLabel(objective) {
  const raw =
    objective?.positionLabel ||
    objective?.positionName ||
    objective?.positionShortName ||
    objective?.position ||
    objective?.name ||
    "";

  const value = String(raw).trim();

  if (!value) return "POS";

  const normalized = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  const abbreviations = {
    po: "PO",
    gk: "PO",
    goalkeeper: "PO",
    portero: "PO",
    arquero: "PO",

    ct: "CT",
    cb: "CT",
    dc: "CT",
    dfc: "CT",
    defender: "CT",
    defensa: "CT",
    "central defender": "CT",
    "centre back": "CT",
    "center back": "CT",

    ld: "LD",
    rb: "LD",
    "right back": "LD",
    "lateral derecho": "LD",

    li: "LI",
    lb: "LI",
    "left back": "LI",
    "lateral izquierdo": "LI",

    mc: "MC",
    cm: "MC",
    midfielder: "MC",
    mediocampista: "MC",
    "central midfielder": "MC",

    mcd: "MCD",
    cdm: "MCD",
    "defensive midfielder": "MCD",
    "mediocentro defensivo": "MCD",

    mco: "MCO",
    cam: "MCO",
    "attacking midfielder": "MCO",
    "mediocentro ofensivo": "MCO",

    md: "MD",
    rm: "MD",
    "right midfielder": "MD",
    "volante derecho": "MD",

    mi: "MI",
    lm: "MI",
    "left midfielder": "MI",
    "volante izquierdo": "MI",

    ei: "EI",
    lw: "EI",
    "left winger": "EI",
    "extremo izquierdo": "EI",

    ed: "ED",
    rw: "ED",
    "right winger": "ED",
    "extremo derecho": "ED",

    dc9: "DC",
    dc: "DC",
    st: "DC",
    cf: "DC",
    fw: "DC",
    forward: "DC",
    delantero: "DC",
    striker: "DC",
    "centre forward": "DC",
    "center forward": "DC",
  };

  return abbreviations[normalized] || value.toUpperCase();
}

function getStatIcon(stat) {
  switch (stat) {
    case "goals":
      return Goal;
    case "assists":
      return HandHelping;
    case "appearances":
    case "matches":
      return Swords;
    default:
      return Trophy;
  }
}

function getObjectiveIcon(objective) {
  switch (getCategory(objective)) {
    case "stat":
      return getStatIcon(objective.stat);
    case "nationality":
      return Flag;
    case "continent":
      return Globe2;
    case "club":
      return Shield;
    default:
      return Trophy;
  }
}

function getContinentName(objective) {
  return (
    objective?.continent ||
    objective?.continentName ||
    objective?.name ||
    objective?.title ||
    "Continente"
  );
}

function getContinentFlag(objective) {
  const continent = getContinentName(objective)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  const flags = {
    europa: "🌍",
    sudamerica: "🌎",
    "norteamerica y centro": "🌎",
    norteamerica: "🌎",
    centroamerica: "🌎",
    africa: "🌍",
    asia: "🌏",
    oceania: "🌏",
  };

  return flags[continent] || "🌐";
}

function getImageUrl(objective) {
  if (typeof objective?.image === "string" && objective.image.trim()) {
    return objective.image.trim();
  }

  if (typeof objective?.logo === "string" && objective.logo.trim()) {
    return objective.logo.trim();
  }

  if (typeof objective?.logoUrl === "string" && objective.logoUrl.trim()) {
    return objective.logoUrl.trim();
  }

  return "";
}

function getFlagImage(objective) {
  if (typeof objective?.flagImage === "string" && objective.flagImage.trim()) {
    return objective.flagImage.trim();
  }

  if (
    typeof objective?.nationality?.flagImage === "string" &&
    objective.nationality.flagImage.trim()
  ) {
    return objective.nationality.flagImage.trim();
  }

  return "";
}

function ObjectiveVisual({ objective, compact = false }) {
  const [imageFailed, setImageFailed] = useState(false);

  if (!objective) {
    return (
      <Shield
        aria-hidden="true"
        className={
          compact
            ? "h-4 w-4 text-[var(--panel-title)]"
            : "h-10 w-10 text-[var(--panel-title)] opacity-70 sm:h-14 sm:w-14"
        }
      />
    );
  }

  const category = getCategory(objective);

  // Posiciones: solo la abreviatura, sin iconos.
  if (category === "position") {
    return (
      <span
        aria-hidden="true"
        className={[
          "max-w-full px-1 text-center font-black leading-none uppercase",
          "text-[var(--panel-title)]",
          compact ? "text-[10px] sm:text-xs" : "text-2xl sm:text-3xl",
        ].join(" ")}
      >
        {getPositionLabel(objective)}
      </span>
    );
  }

  // Continentes: icono arriba y nombre debajo.
  if (category === "continent") {
    return (
      <div
        className={[
          "flex h-full w-full min-w-0 flex-col items-center justify-center",
          compact ? "gap-0.5 p-0" : "gap-1.5 p-1 sm:gap-2",
        ].join(" ")}
      >
        <span
          aria-hidden="true"
          className={
            compact
              ? "select-none text-base leading-none sm:text-lg"
              : "select-none text-4xl leading-none sm:text-5xl"
          }
        >
          {getContinentFlag(objective)}
        </span>

        <span
          className={[
            "max-w-full text-center font-extrabold leading-tight text-[var(--panel-title)]",
            compact
              ? "line-clamp-2 text-[7px] sm:text-[8px]"
              : "line-clamp-2 px-0.5 text-[10px] sm:text-xs",
          ].join(" ")}
        >
          {getContinentName(objective)}
        </span>
      </div>
    );
  }

  // Imágenes de clubes, competiciones y logros.
  const image = getImageUrl(objective);

  const supportsImage = [
    "club",
    "competition",
    "achievement",
    "trophy",
    "award",
  ].includes(category);

  if (supportsImage && image && !imageFailed) {
    return (
      <img
        src={image}
        alt=""
        draggable={false}
        loading="eager"
        decoding="async"
        className={
          compact
            ? "block h-full w-full object-contain"
            : "block h-full w-full object-contain p-2 sm:p-3"
        }
        onError={() => setImageFailed(true)}
      />
    );
  }

  // La URL de la bandera debe venir del backend.
  // No se normalizan códigos ni se construyen URLs aquí.
  if (category === "nationality") {
    const flagImage = getFlagImage(objective);

    if (flagImage && !imageFailed) {
      return (
        <img
          src={flagImage}
          alt=""
          draggable={false}
          loading="eager"
          decoding="async"
          className={
            compact
              ? "block h-full w-full object-contain"
              : "block h-auto max-h-full w-full max-w-[88%] object-contain"
          }
          onError={() => setImageFailed(true)}
        />
      );
    }

    return (
      <Flag
        aria-hidden="true"
        className={
          compact
            ? "h-4 w-4 text-[var(--panel-title)]"
            : "h-10 w-10 text-[var(--panel-title)] sm:h-14 sm:w-14"
        }
      />
    );
  }

  const ObjectiveIcon = getObjectiveIcon(objective);

  return (
    <ObjectiveIcon
      aria-hidden="true"
      className={
        compact
          ? "h-4 w-4 text-[var(--panel-title)]"
          : "h-10 w-10 text-[var(--panel-title)] sm:h-14 sm:w-14"
      }
      strokeWidth={1.7}
    />
  );
}

function ObjectiveBadge({ objective }) {
  return (
    <span className="pointer-events-none absolute right-1 top-1 z-10 flex h-9 w-9 items-center justify-center overflow-hidden rounded-md border border-[color:color-mix(in_srgb,var(--panel-title)_15%,transparent)] bg-[var(--panel-card-bg)] p-1 shadow-md sm:right-1.5 sm:top-1.5 sm:h-10 sm:w-10 sm:p-1.5">
      <ObjectiveVisual objective={objective} compact />
    </span>
  );
}

function BingoCell({
  cell,
  index,
  onCellClick,
  disabled = false,
  showTooltip = false,
  feedback = null,
}) {
  const [playerImageFailed, setPlayerImageFailed] = useState(false);

  const player = cell?.player;
  const objective = cell?.objective;
  const completed = Boolean(player);
  const playerName = getPlayerName(player);
  const objectiveDescription = getObjectiveDescription(objective);
  const objectiveTooltip = getObjectiveTooltip(objective);
  const interactive = typeof onCellClick === "function";
  const canInteract = interactive && !completed && !disabled;

  const feedbackClass =
    feedback === "correct"
      ? "bingo-cell-correct"
      : feedback === "error"
        ? "bingo-cell-error"
        : "";

  const cellClassName = [
    "relative flex aspect-square min-w-0 items-center justify-center",
    "overflow-hidden rounded-xl border-2 p-1.5 sm:rounded-2xl sm:p-2",
    "border-[color:color-mix(in_srgb,var(--panel-title)_15%,transparent)]",
    "transition-[transform,border-color,box-shadow] duration-200 ease-out",
    "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]",
    "bg-[var(--panel-card-bg)]",
    canInteract
      ? [
          "cursor-pointer",
          "hover:-translate-y-1 hover:scale-[1.025]",
          "hover:border-[var(--primary)] hover:shadow-lg",
          "active:translate-y-0 active:scale-[0.98]",
        ].join(" ")
      : "cursor-default",
    feedbackClass,
  ]
    .filter(Boolean)
    .join(" ");

  const cellContent = completed ? (
    <>
      <div className="absolute inset-0 flex items-center justify-center overflow-hidden rounded-[inherit] bg-white">
        {player?.profileImage && !playerImageFailed ? (
          <img
            src={player.profileImage}
            alt=""
            draggable={false}
            className="absolute inset-0 h-full w-full rounded-[inherit] object-cover"
            loading="eager"
            decoding="async"
            onError={() => setPlayerImageFailed(true)}
          />
        ) : (
          <span className="text-lg font-black text-[var(--panel-title)] sm:text-2xl">
            {getInitials(playerName)}
          </span>
        )}
      </div>

      <ObjectiveBadge objective={objective} />
    </>
  ) : (
    <div className="flex h-full w-full flex-col items-center justify-center">
      <div
        className={[
          "flex min-h-0 w-full flex-1 items-center justify-center",
          getCategory(objective) === "continent" ? "pb-0" : "",
        ].join(" ")}
      >
        <ObjectiveVisual objective={objective} />
      </div>

      {getCategory(objective) === "stat" && (
        <span className="max-w-full shrink-0 truncate px-0.5 pb-1 text-center text-[10px] font-extrabold leading-tight text-[var(--panel-title)] sm:text-xs">
          {objectiveDescription}
        </span>
      )}
    </div>
  );

  const accessibleName = completed
    ? `${objectiveTooltip}: ${playerName}`
    : objectiveTooltip;

  const cellElement = interactive ? (
    <button
      type="button"
      onClick={() => {
        if (canInteract) onCellClick(index);
      }}
      disabled={disabled || completed}
      aria-label={accessibleName}
      className={cellClassName}
    >
      {cellContent}
    </button>
  ) : (
    <div role="img" aria-label={accessibleName} className={cellClassName}>
      {cellContent}
    </div>
  );

  if (!showTooltip) return cellElement;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{cellElement}</TooltipTrigger>

      <TooltipContent
        side="top"
        align="center"
        sideOffset={8}
        className="z-50 max-w-[300px] rounded-xl border border-white/10 bg-[var(--navbar-tooltip-bg)] px-3 py-2 text-center text-[var(--navbar-tooltip-text)] shadow-2xl"
      >
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-semibold">{objectiveTooltip}</span>
          {completed && (
            <span className="text-xs font-medium opacity-80">{playerName}</span>
          )}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

export default function BingoGrid({
  board = [],
  onCellClick,
  disabled = false,
  showTooltips = false,
  className = "w-full max-w-[400px]",
  lastAction = null,
  lastActionIndex = null,
  feedbackVersion = 0,
}) {
  const feedbackType =
    lastAction === "placed"
      ? "correct"
      : lastAction === "invalid"
        ? "error"
        : null;

  const grid = (
    <>
      <div className={`grid grid-cols-3 gap-2 sm:gap-3 ${className}`}>
        {board.map((cell, index) => {
          const isFeedbackCell =
            feedbackType !== null && lastActionIndex === index;

          return (
            <BingoCell
              key={`${cell?.objective?.id || index}-${isFeedbackCell ? feedbackVersion : 0}`}
              cell={cell}
              index={index}
              onCellClick={onCellClick}
              disabled={disabled}
              showTooltip={showTooltips}
              feedback={isFeedbackCell ? feedbackType : null}
            />
          );
        })}
      </div>

      <style jsx global>{`
        @keyframes bingo-correct {
          0% {
            transform: scale(1);
            box-shadow: inset 0 0 0 0 rgb(34 197 94 / 0%);
          }
          35% {
            transform: scale(1.045);
            box-shadow:
              inset 0 0 0 3px rgb(34 197 94 / 95%),
              0 0 18px rgb(34 197 94 / 35%);
          }
          65% {
            transform: scale(0.99);
            box-shadow:
              inset 0 0 0 2px rgb(34 197 94 / 75%),
              0 0 10px rgb(34 197 94 / 20%);
          }
          100% {
            transform: scale(1);
            box-shadow: inset 0 0 0 0 rgb(34 197 94 / 0%);
          }
        }

        @keyframes bingo-error {
          0%,
          100% {
            transform: translateX(0);
          }
          20% {
            transform: translateX(-5px);
          }
          40% {
            transform: translateX(5px);
          }
          60% {
            transform: translateX(-4px);
          }
          80% {
            transform: translateX(3px);
          }
        }

        .bingo-cell-correct {
          animation: bingo-correct 520ms ease-out;
        }

        .bingo-cell-error {
          border-color: rgb(239 68 68 / 95%) !important;
          box-shadow:
            inset 0 0 0 2px rgb(239 68 68 / 80%),
            0 0 14px rgb(239 68 68 / 25%);
          animation: bingo-error 380ms ease-in-out;
        }

        @media (prefers-reduced-motion: reduce) {
          .bingo-cell-correct,
          .bingo-cell-error {
            animation: none !important;
          }

          .bingo-cell-correct {
            outline: 2px solid rgb(34 197 94 / 85%);
          }

          .bingo-cell-error {
            outline: 2px solid rgb(239 68 68 / 85%);
          }
        }
      `}</style>
    </>
  );

  if (!showTooltips) return grid;

  return <TooltipProvider delayDuration={0}>{grid}</TooltipProvider>;
}
