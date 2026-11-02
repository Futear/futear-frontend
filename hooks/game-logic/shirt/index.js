import { now } from "@/lib/date/now";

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

/* =========================================
   YEARS HELPERS
========================================= */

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
   STEP BUILDER
========================================= */

function buildSteps({ shirt, context, gameType, scopeSlug }) {
  if (!shirt) return [];

  const steps = [];
  const isClub = shirt.ownerType === "club";

  if (context === "global") {
    steps.push({
      type: "ownerType",
      label: "¿Es una camiseta de club o selección?",
    });

    steps.push({
      type: "ownerSelect",
      label: "Buscá el equipo correspondiente",
    });
  }

  if (context === "competition") {
    steps.push({
      type: "ownerSelect",
      label:
        shirt.ownerType === "club"
          ? "¿De qué club es esta camiseta?"
          : "¿De qué selección es esta camiseta?",
    });
  }

  if (context !== "competition" && shirt.badgeVariant) {
    steps.push({
      type: "badgeVariant",
      label: "¿El escudo es oficial o alternativo?",
    });
  }

  if (shirt.brand) {
    steps.push({
      type: "brand",
      label: "¿Qué marca hizo esta camiseta?",
    });
  }

  if (isClub && shirt.sponsors?.length) {
    steps.push({
      type: "sponsor",
      label: "¿Cuál era el sponsor principal?",
    });
  }

  if (shirt.type) {
    steps.push({
      type: "kitType",
      label: "¿Qué tipo de camiseta es?",
    });
  }

  /* =========================================
     FINAL STEP: YEARS / WORLD CUP
  ========================================= */

  const yearsUsed = getUniqueYears(shirt.yearsUsed);

  if (yearsUsed.length > 0) {
    if (gameType === "shirt-mundial") {
      steps.push({
        type: "worldCup",
        label: "¿En qué Mundial se utilizó?",
      });
    } else if (scopeSlug !== "futmudial" && scopeSlug !== "futmundial") {
      const answerCount = yearsUsed.length;

      steps.push({
        type: "years",
        answerCount,
        label:
          answerCount === 1
            ? "¿En qué año se utilizó? Seleccioná 1 año."
            : `¿En qué años se utilizó? Seleccioná ${answerCount} años.`,
      });
    }
  }

  return steps;
}

/* =========================================
   ANSWER CHECK
========================================= */

function isCorrect({ step, answer, shirt, state }) {
  const value = normalize(answer);

  switch (step.type) {
    case "ownerType": {
      const normalizedAnswer =
        value === "club"
          ? "club"
          : value === "seleccion"
            ? "nationalteam"
            : value;

      return normalizedAnswer === normalize(shirt.ownerType);
    }

    case "ownerSelect":
      return Boolean(
        state.selectedEntityId &&
        String(state.selectedEntityId) === String(shirt.owner?._id),
      );

    case "badgeVariant":
      return normalize(shirt.badgeVariant) === value;

    case "brand":
      return normalize(shirt.brand) === value;

    case "sponsor":
      return Boolean(
        shirt.sponsors?.some((sponsor) => normalize(sponsor) === value),
      );

    case "kitType":
      return normalize(shirt.type) === value;

    case "years": {
      const selectedYears = getUniqueYears(
        Array.isArray(answer) ? answer : [answer],
      );

      const correctYears = getUniqueYears(shirt.yearsUsed);

      if (
        !Number.isInteger(step.answerCount) ||
        step.answerCount < 1 ||
        selectedYears.length !== step.answerCount ||
        correctYears.length !== step.answerCount
      ) {
        return false;
      }

      return (
        selectedYears.length === correctYears.length &&
        selectedYears.every((year, index) => year === correctYears[index])
      );
    }

    case "worldCup":
      return Boolean(
        shirt.yearsUsed?.some((year) => String(year) === String(answer)),
      );

    default:
      return false;
  }
}

/* =========================================
   HELPERS
========================================= */

function getSponsorAnswer(shirt) {
  return (
    shirt?.sponsors?.find(
      (sponsor) => String(sponsor ?? "").trim().length > 0,
    ) ?? ""
  );
}

function advanceStep(state, answerRecord) {
  const nextStep = state.currentStep + 1;

  const answers = answerRecord
    ? [...state.answers, answerRecord]
    : state.answers;

  const nextState = {
    ...state,
    currentStep: nextStep,
    input: "",
    selectedEntityId: null,
    answers,
    pendingSponsorReveal: false,
    pendingSponsorAnswer: "",
    sponsorRevealOfferedForStep: null,
    awaitingSponsorContinue: false,
    revealedSponsorAnswer: "",
  };

  if (nextStep >= state.steps.length) {
    const finalState = {
      ...nextState,
      gameWon: true,
      gameOver: true,
    };

    return {
      phase: "END",
      state: finalState,
      result: {
        win: true,
        gameData: finalState,
      },
    };
  }

  return { state: nextState };
}

function finishGame(state, win = false, overrides = {}) {
  const finalState = {
    ...state,
    ...overrides,
    gameWon: win,
    gameOver: true,
  };

  return {
    phase: "END",
    state: finalState,
    result: {
      win,
      gameData: finalState,
    },
  };
}

/* =========================================
   LOGIC
========================================= */

export const shirtLogic = {
  setup: ({ content, mode, datasets, gameDefinition, scope }) => {
    const shirt = content?.shirt || null;

    const context = datasets?.context || "global";
    const gameType = gameDefinition?.gameType || "shirt";
    const scopeSlug = scope?.slug;
    const isTimeMode = mode?.type === "time";

    const steps = buildSteps({
      shirt,
      context,
      gameType,
      scopeSlug,
    });

    return {
      state: {
        shirt,
        currentStep: 0,
        steps,
        input: "",
        selectedEntityId: null,

        mistakes: 0,
        lives: mode?.baseValue ?? 3,
        timeLeft: isTimeMode ? (mode?.baseValue ?? 180) : null,

        answers: [],

        // Ayuda especial del paso de sponsor.
        pendingSponsorReveal: false,
        pendingSponsorAnswer: "",
        sponsorRevealOfferedForStep: null,
        awaitingSponsorContinue: false,
        revealedSponsorAnswer: "",

        gameWon: false,
        gameOver: false,
        startedAt: now(),
      },
      context: {},
    };
  },

  resolver: ({ action, state }) => {
    if (state.gameOver) return null;

    switch (action.type) {
      /* =========================================
         INPUT
      ========================================= */

      case "SET_INPUT":
        if (state.pendingSponsorReveal || state.awaitingSponsorContinue) {
          return null;
        }

        return {
          state: {
            ...state,
            input: action.payload ?? "",
          },
        };

      case "SET_SELECTED_ENTITY":
        if (state.pendingSponsorReveal || state.awaitingSponsorContinue) {
          return null;
        }

        return {
          state: {
            ...state,
            selectedEntityId: action.payload ?? null,
          },
        };

      /* =========================================
         SUBMIT ANSWER
      ========================================= */

      case "SUBMIT": {
        if (state.pendingSponsorReveal || state.awaitingSponsorContinue) {
          return null;
        }

        const step = state.steps[state.currentStep];

        if (!step) return null;

        // Validación definitiva de la cantidad seleccionada.
        // No permite responder con una selección incompleta,
        // con años duplicados ni con una cantidad excesiva.
        if (step.type === "years") {
          const selectedYears = getUniqueYears(
            Array.isArray(state.input)
              ? state.input
              : state.input != null && state.input !== ""
                ? [state.input]
                : [],
          );

          if (
            !Number.isInteger(step.answerCount) ||
            step.answerCount < 1 ||
            selectedYears.length !== step.answerCount ||
            getUniqueYears(state.shirt?.yearsUsed).length !== step.answerCount
          ) {
            return null;
          }
        }

        const correct = isCorrect({
          step,
          answer: state.input,
          shirt: state.shirt,
          state,
        });

        // Respuesta correcta: avanzar normalmente.
        if (correct) {
          return advanceStep(state, {
            step: step.type,
            correct: true,
            answer: state.input,
          });
        }

        // Toda respuesta incorrecta descuenta una vida.
        const newLives = Math.max(0, state.lives - 1);
        const newMistakes = (state.mistakes ?? 0) + 1;

        const failedAnswer = {
          step: step.type,
          correct: false,
          answer: state.input,
        };

        const updatedAnswers = [...state.answers, failedAnswer];

        // Si se queda sin vidas, termina la partida.
        if (newLives <= 0) {
          return finishGame(state, false, {
            lives: 0,
            mistakes: newMistakes,
            answers: updatedAnswers,
            input: "",
            selectedEntityId: null,
            pendingSponsorReveal: false,
            pendingSponsorAnswer: "",
            awaitingSponsorContinue: false,
            revealedSponsorAnswer: "",
          });
        }

        // Sponsor incorrecto: ofrece revelar o reintentar.
        if (step.type === "sponsor") {
          return {
            state: {
              ...state,
              lives: newLives,
              mistakes: newMistakes,
              answers: updatedAnswers,

              input: "",
              selectedEntityId: null,

              pendingSponsorReveal: true,
              pendingSponsorAnswer: state.input,
              sponsorRevealOfferedForStep: state.currentStep,

              awaitingSponsorContinue: false,
              revealedSponsorAnswer: "",
            },
          };
        }

        // Resto de preguntas: comportamiento habitual.
        return {
          state: {
            ...state,
            lives: newLives,
            mistakes: newMistakes,
            answers: updatedAnswers,
            input: "",
            selectedEntityId: null,
          },
        };
      }

      /* =========================================
         SPONSOR: REVEAL ANSWER
      ========================================= */

      case "REVEAL_SPONSOR": {
        const step = state.steps[state.currentStep];

        if (step?.type !== "sponsor" || !state.pendingSponsorReveal) {
          return null;
        }

        const sponsorAnswer = getSponsorAnswer(state.shirt);

        if (!sponsorAnswer) {
          return {
            state: {
              ...state,
              pendingSponsorReveal: false,
              pendingSponsorAnswer: "",
              input: "",
              selectedEntityId: null,
            },
          };
        }

        return {
          state: {
            ...state,
            pendingSponsorReveal: false,
            awaitingSponsorContinue: true,
            revealedSponsorAnswer: sponsorAnswer,
            input: "",
            selectedEntityId: null,
          },
        };
      }

      /* =========================================
         SPONSOR: RETRY
      ========================================= */

      case "RETRY_SPONSOR": {
        const step = state.steps[state.currentStep];

        if (step?.type !== "sponsor" || !state.pendingSponsorReveal) {
          return null;
        }

        // No devuelve la vida que ya perdió.
        return {
          state: {
            ...state,
            pendingSponsorReveal: false,
            pendingSponsorAnswer: "",
            input: "",
            selectedEntityId: null,
          },
        };
      }

      /* =========================================
         SPONSOR: CONTINUE AFTER REVEAL
      ========================================= */

      case "CONTINUE_AFTER_REVEAL": {
        const step = state.steps[state.currentStep];

        if (step?.type !== "sponsor" || !state.awaitingSponsorContinue) {
          return null;
        }

        // Marca el último error de sponsor como revelado.
        const answers = [...state.answers];

        for (let i = answers.length - 1; i >= 0; i--) {
          if (
            answers[i].step === "sponsor" &&
            answers[i].correct === false &&
            !answers[i].revealed
          ) {
            answers[i] = {
              ...answers[i],
              revealed: true,
              revealedAnswer: state.revealedSponsorAnswer,
            };
            break;
          }
        }

        return advanceStep({
          ...state,
          answers,
        });
      }

      /* =========================================
         TIMER
      ========================================= */

      case "TIME_END":
        return finishGame(state, false);

      default:
        return null;
    }
  },
};
