"use client";

import { useEffect, useState } from "react";
import { CheckCircle, XCircle, Eye, RotateCcw, ArrowRight } from "lucide-react";

import GameModeIndicator from "@/components/GameModeIndicator";
import ClubAutocomplete from "@/components/club-autocomplete";
import NationalTeamAutocomplete from "@/components/nationalteam-autocomplete";
import { WORLD_CUPS } from "@/data/worldCups";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/* =========================================
   IMAGE
========================================= */

function getImageForStep(stepType, shirt) {
  if (!shirt) return null;

  switch (stepType) {
    case "owner":
    case "ownerType":
    case "ownerSelect":
    case "badgeVariant":
      return shirt.images?.base;

    case "brand":
      return shirt.images?.withBadge || shirt.images?.base;

    case "sponsor":
      return (
        shirt.images?.withBrand || shirt.images?.withBadge || shirt.images?.base
      );

    case "kitType":
    case "years":
    case "worldCup":
      return (
        shirt.images?.full?.[0] ||
        shirt.images?.withBrand ||
        shirt.images?.withBadge ||
        shirt.images?.base
      );

    default:
      return shirt.images?.base;
  }
}

/* =========================================
   NORMALIZE
========================================= */

function normalize(str) {
  return String(str ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function getUniqueYears(years) {
  return [
    ...new Set(
      (Array.isArray(years) ? years : [])
        .filter(
          (year) =>
            year != null &&
            String(year).trim() !== "" &&
            Number.isFinite(Number(year)),
        )
        .map(String),
    ),
  ].sort((a, b) => Number(a) - Number(b));
}

/* =========================================
   CLIENT CHECK
========================================= */

function isCorrectClient({ step, answer, shirt }) {
  const value = normalize(answer);

  switch (step?.type) {
    case "ownerType": {
      const normalizedAnswer = value === "seleccion" ? "nationalteam" : value;

      return normalizedAnswer === normalize(shirt?.ownerType);
    }

    case "badgeVariant":
      return normalize(shirt?.badgeVariant) === value;

    case "brand":
      return normalize(shirt?.brand) === value;

    case "sponsor":
      return Boolean(
        shirt?.sponsors?.some((sponsor) => normalize(sponsor) === value),
      );

    case "kitType":
      return normalize(shirt?.type) === value;

    case "years": {
      const selectedYears = getUniqueYears(
        Array.isArray(answer) ? answer : [answer],
      );

      const correctYears = getUniqueYears(shirt?.yearsUsed);
      const required = step.answerCount ?? correctYears.length;

      return (
        selectedYears.length === required &&
        correctYears.length === required &&
        selectedYears.every((year, index) => year === correctYears[index])
      );
    }

    case "worldCup":
      return Boolean(
        shirt?.yearsUsed?.some((year) => String(year) === String(answer)),
      );

    default:
      return false;
  }
}

/* =========================================
   BUTTON STYLES
========================================= */

const optionButtonClass = `
  px-4 py-3 rounded-xl border-2
  border-[var(--white)] text-[var(--white)]
  font-bold transition-all
  hover:bg-[var(--white)]
  hover:text-[var(--primary)]
  active:scale-95
  disabled:opacity-50 disabled:cursor-not-allowed
`;

const primaryButtonClass = `
  w-full py-3 rounded-xl
  bg-[var(--panel-button-bg)]
  text-[var(--panel-button-text)]
  font-bold transition-all
  hover:scale-[1.02]
  active:scale-95
  disabled:opacity-50 disabled:cursor-not-allowed
`;

const secondaryButtonClass = `
  w-full py-3 rounded-xl
  border-2 border-[var(--white)]
  text-[var(--white)] font-bold
  transition-all
  hover:bg-[var(--white)]
  hover:text-[var(--primary)]
  active:scale-95
`;

/* =========================================
   COMPONENT
========================================= */

export default function ShirtPlayingScreen({
  game,
  cachedClubs = [],
  cachedNationalTeams = [],
}) {
  const { state, dispatch } = game;
  const mode = game.mode;

  const {
    shirt,
    currentStep,
    steps,
    input,
    lives,
    pendingSponsorReveal,
    awaitingSponsorContinue,
    revealedSponsorAnswer,
  } = state;

  const step = steps?.[currentStep];
  const image = getImageForStep(step?.type, shirt);

  const [showFeedback, setShowFeedback] = useState(null);
  const [selectedYears, setSelectedYears] = useState([]);

  const helpIsOpen =
    Boolean(pendingSponsorReveal) || Boolean(awaitingSponsorContinue);

  const expectedYearsCount =
    step?.type === "years"
      ? (step.answerCount ?? getUniqueYears(shirt?.yearsUsed).length)
      : 0;

  // Limpia la selección al cambiar de pregunta o camiseta.
  useEffect(() => {
    setSelectedYears([]);
  }, [currentStep, shirt]);

  /* =========================================
     SUBMIT
  ========================================= */

  function submitValue(value) {
    if (!step || helpIsOpen) return;

    // No permitir confirmar años si la cantidad no coincide.
    if (step.type === "years") {
      const selected = getUniqueYears(Array.isArray(value) ? value : [value]);

      if (selected.length !== expectedYearsCount || expectedYearsCount < 1) {
        return;
      }
    }

    const correct = isCorrectClient({
      step,
      answer: value,
      shirt,
    });

    setShowFeedback({
      correct,
      message: correct ? "Correcto" : "Incorrecto",
    });

    setTimeout(() => {
      setShowFeedback(null);
    }, 650);

    dispatch({
      type: "SET_INPUT",
      payload: value,
    });

    setTimeout(() => {
      dispatch({ type: "SUBMIT" });
    }, 0);
  }

  function submitCurrentInput() {
    if (!input?.trim() || helpIsOpen || step?.type === "years") {
      return;
    }

    submitValue(input.trim());
  }

  /* =========================================
     YEARS: MULTIPLE SELECTION
  ========================================= */

  function renderYears() {
    const currentYear = new Date().getFullYear();

    const years = Array.from(
      { length: currentYear - 1979 },
      (_, index) => 1980 + index,
    );

    const required = expectedYearsCount;
    const selectedCount = selectedYears.length;

    const canConfirm =
      required > 0 && selectedCount === required && !helpIsOpen;

    function toggleYear(year) {
      const value = String(year);

      setSelectedYears((previous) => {
        if (previous.includes(value)) {
          return previous.filter((item) => item !== value);
        }

        // No permite superar la cantidad solicitada.
        if (previous.length >= required) {
          return previous;
        }

        return [...previous, value];
      });
    }

    function submitYears() {
      if (!canConfirm) return;

      submitValue([...selectedYears].sort((a, b) => Number(a) - Number(b)));
    }

    return (
      <div className="space-y-3">
        {/* SELECTOR DE AÑOS */}

        <div className="max-h-44 overflow-y-auto overflow-x-hidden career-scroll pr-1">
          <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-1.5 py-1">
            {years.map((year) => {
              const value = String(year);
              const selected = selectedYears.includes(value);
              const limitReached = selectedCount >= required;

              const disabled = helpIsOpen || (!selected && limitReached);

              return (
                <button
                  key={year}
                  type="button"
                  disabled={disabled}
                  aria-pressed={selected}
                  onClick={() => toggleYear(year)}
                  className={`
                    h-9 rounded-md border-2 text-[11px] font-bold
                    transition-all active:scale-95
                    disabled:cursor-not-allowed disabled:opacity-40
                    ${
                      selected
                        ? "border-[var(--panel-button-bg)] bg-[var(--panel-button-bg)] text-[var(--panel-button-text)]"
                        : "border-[var(--white)] text-[var(--white)] hover:bg-[var(--white)] hover:text-[var(--primary)]"
                    }
                  `}
                >
                  {String(year).slice(-2)}
                </button>
              );
            })}
          </div>
        </div>

        {/* CONFIRMAR */}

        <button
          type="button"
          onClick={submitYears}
          disabled={!canConfirm}
          className={primaryButtonClass}
        >
          Confirmar {selectedCount}/{required}
        </button>
      </div>
    );
  }

  /* =========================================
     WORLD CUPS
  ========================================= */

  function renderWorldCups() {
    return (
      <TooltipProvider delayDuration={0}>
        <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
          {WORLD_CUPS.map((cup) => (
            <Tooltip key={cup.year}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  disabled={helpIsOpen}
                  onClick={() => submitValue(String(cup.year))}
                  className="
                    rounded-xl border-2 border-[var(--white)]
                    bg-[var(--white)] p-1 font-bold overflow-hidden
                    flex flex-col items-center justify-center gap-1
                    transition-all hover:scale-105
                    disabled:opacity-50
                  "
                >
                  <img
                    src={cup.logo}
                    alt={cup.name}
                    className="h-16 w-16 object-contain"
                  />
                </button>
              </TooltipTrigger>

              <TooltipContent
                className="
                  bg-[var(--navbar-tooltip-bg)]
                  text-[var(--navbar-tooltip-text)]
                  border-0
                "
              >
                {cup.year}
              </TooltipContent>
            </Tooltip>
          ))}
        </div>
      </TooltipProvider>
    );
  }

  /* =========================================
     OWNER SELECT
  ========================================= */

  function renderOwnerSelect() {
    const previousOwnerType = state.answers?.find(
      (answer) => answer.step === "ownerType",
    )?.answer;

    const isClub =
      previousOwnerType != null
        ? previousOwnerType === "club"
        : shirt?.ownerType === "club";

    function handleSubmit() {
      if (!input?.trim() || helpIsOpen) return;

      dispatch({ type: "SUBMIT" });
    }

    return (
      <div className="space-y-4">
        {isClub ? (
          <ClubAutocomplete
            value={input}
            onChange={(value) => {
              dispatch({
                type: "SET_INPUT",
                payload: value,
              });

              dispatch({
                type: "SET_SELECTED_ENTITY",
                payload: null,
              });
            }}
            onSelect={(item) => {
              dispatch({
                type: "SET_INPUT",
                payload: item.name,
              });

              dispatch({
                type: "SET_SELECTED_ENTITY",
                payload: item._id,
              });
            }}
            onSubmitTrigger={handleSubmit}
            cachedClubs={cachedClubs}
            isGlobal={true}
          />
        ) : (
          <NationalTeamAutocomplete
            value={input}
            onChange={(value) => {
              dispatch({
                type: "SET_INPUT",
                payload: value,
              });

              dispatch({
                type: "SET_SELECTED_ENTITY",
                payload: null,
              });
            }}
            onSelect={(item) => {
              dispatch({
                type: "SET_INPUT",
                payload: item.name,
              });

              dispatch({
                type: "SET_SELECTED_ENTITY",
                payload: item._id,
              });
            }}
            onSubmitTrigger={handleSubmit}
            cachedNationalTeams={cachedNationalTeams}
            isGlobal={true}
          />
        )}

        <button
          type="button"
          onClick={handleSubmit}
          disabled={!input?.trim() || helpIsOpen}
          className={primaryButtonClass}
        >
          Confirmar
        </button>
      </div>
    );
  }

  /* =========================================
     STEP INPUTS
  ========================================= */

  function renderStepInput() {
    if (!step) {
      return (
        <p className="text-center text-[var(--panel-card-text)]">
          No hay más preguntas disponibles.
        </p>
      );
    }

    if (step.type === "ownerType") {
      return (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={helpIsOpen}
            onClick={() => submitValue("club")}
            className={optionButtonClass}
          >
            Club
          </button>

          <button
            type="button"
            disabled={helpIsOpen}
            onClick={() => submitValue("nationalteam")}
            className={optionButtonClass}
          >
            Selección
          </button>
        </div>
      );
    }

    if (step.type === "ownerSelect") {
      return renderOwnerSelect();
    }

    if (step.type === "badgeVariant") {
      return (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={helpIsOpen}
            onClick={() => submitValue("official")}
            className={optionButtonClass}
          >
            Oficial
          </button>

          <button
            type="button"
            disabled={helpIsOpen}
            onClick={() => submitValue("alternative")}
            className={optionButtonClass}
          >
            Alternativo
          </button>
        </div>
      );
    }

    if (step.type === "kitType") {
      return (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <button
            type="button"
            disabled={helpIsOpen}
            onClick={() => submitValue("Titular")}
            className={optionButtonClass}
          >
            Titular
          </button>

          <button
            type="button"
            disabled={helpIsOpen}
            onClick={() => submitValue("Suplente")}
            className={optionButtonClass}
          >
            Suplente
          </button>

          <button
            type="button"
            disabled={helpIsOpen}
            onClick={() => submitValue("Especial")}
            className={`${optionButtonClass} col-span-2 sm:col-span-1`}
          >
            Especial
          </button>
        </div>
      );
    }

    if (step.type === "years") {
      return renderYears();
    }

    if (step.type === "worldCup") {
      return renderWorldCups();
    }

    return (
      <div className="space-y-4">
        <input
          value={typeof input === "string" ? input : ""}
          disabled={helpIsOpen}
          onChange={(event) => {
            dispatch({
              type: "SET_INPUT",
              payload: event.target.value,
            });
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              submitCurrentInput();
            }
          }}
          className="
            w-full px-4 py-3 rounded-xl border-2
            bg-[var(--white)] text-[var(--primary)]
            dark:text-[var(--secondary)]
            placeholder:text-[var(--gris)]
            focus:outline-none
            disabled:opacity-60
          "
          placeholder="Escribí tu respuesta..."
        />

        <button
          type="button"
          onClick={submitCurrentInput}
          disabled={!input?.trim() || helpIsOpen}
          className={primaryButtonClass}
        >
          Confirmar
        </button>
      </div>
    );
  }

  /* =========================================
     SPONSOR HELP
  ========================================= */

  function renderSponsorHelp() {
    if (pendingSponsorReveal) {
      return (
        <div className="space-y-4 text-[var(--panel-card-text)]">
          <div className="flex items-start gap-3">
            <Eye className="h-5 w-5 shrink-0 mt-0.5 opacity-80" />

            <div className="space-y-1">
              <p className="font-bold">¿Querés revelar el sponsor?</p>

              <p className="text-sm opacity-75">
                Los sponsors antiguos pueden ser difíciles de recordar. Podés
                ver la respuesta y continuar sin perder una vida, o intentarlo
                una vez más.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => dispatch({ type: "REVEAL_SPONSOR" })}
              className={primaryButtonClass}
            >
              <span className="inline-flex items-center justify-center gap-2">
                <Eye className="h-4 w-4" />
                Revelar sponsor
              </span>
            </button>

            <button
              type="button"
              onClick={() => dispatch({ type: "RETRY_SPONSOR" })}
              className={secondaryButtonClass}
            >
              <span className="inline-flex items-center justify-center gap-2">
                <RotateCcw className="h-4 w-4" />
                Intentar de nuevo
              </span>
            </button>
          </div>
        </div>
      );
    }

    if (awaitingSponsorContinue) {
      return (
        <div className="space-y-4 text-[var(--panel-card-text)]">
          <div className="flex items-start gap-3">
            <CheckCircle className="h-5 w-5 shrink-0 mt-0.5" />

            <div className="space-y-1">
              <p className="font-bold">Sponsor revelado</p>

              <p className="text-sm opacity-75">
                El sponsor principal de esta camiseta era:
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--white)]/30 px-4 py-4 text-center">
            <p className="text-xl font-bold break-words">
              {revealedSponsorAnswer}
            </p>
          </div>

          <button
            type="button"
            onClick={() => dispatch({ type: "CONTINUE_AFTER_REVEAL" })}
            className={primaryButtonClass}
          >
            <span className="inline-flex items-center justify-center gap-2">
              Continuar
              <ArrowRight className="h-4 w-4" />
            </span>
          </button>
        </div>
      );
    }

    return null;
  }

  /* =========================================
     RENDER
  ========================================= */

  return (
    <div className="h-full flex flex-col md:flex-row">
      {/* FEEDBACK OVERLAY */}

      {showFeedback?.message && (
        <div className="fixed inset-0 flex items-center justify-center z-50 pointer-events-none">
          <div
            className="
              px-4 py-3 rounded-xl flex items-center gap-2
              shadow-lg scale-110 text-sm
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

      {/* LEFT: SHIRT IMAGE */}

      <div className="w-full md:w-1/2 h-[45%] md:h-full flex items-center justify-center p-4">
        {image && (
          <img
            src={image}
            alt={shirt?.owner?.name || "Camiseta"}
            className="max-h-full max-w-full object-contain drop-shadow-2xl"
          />
        )}
      </div>

      {/* RIGHT: GAME */}

      <div className="w-full md:w-1/2 h-[55%] md:h-full flex items-center justify-center bg-[var(--panel-bg)] p-4 overflow-y-auto">
        <div className="w-full max-w-lg">
          <div className="flex justify-center mb-4">
            <GameModeIndicator
              mode={mode}
              lives={lives}
              startedAt={state.startedAt}
              timeLeft={state.timeLeft}
              onTimeEnd={() => dispatch({ type: "TIME_END" })}
            />
          </div>

          <div className="rounded-3xl bg-[var(--panel-card-bg)] p-6 shadow-2xl">
            <div className="text-center mb-6">
              <p className="mt-2 text-[var(--panel-card-text)] text-lg font-semibold">
                {step?.label}
              </p>
            </div>

            {helpIsOpen ? renderSponsorHelp() : renderStepInput()}

            <div className="mt-6 text-center text-sm opacity-70 text-[var(--panel-card-text)]">
              Paso {Math.min(currentStep + 1, steps.length)} de {steps.length}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
