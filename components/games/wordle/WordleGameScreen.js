"use client";

import { useCallback, useEffect, useMemo } from "react";
import WordleGrid from "./WordleGrid";
import WordleKeyboard from "./WordleKeyboard";

export default function WordleGameScreen({ game }) {
  const { state, dispatch } = game;

  const {
    attempts = [],
    currentGuess = "",
    gameOver,
    word,
    maxAttempts = 6,
  } = state;

  const { entityTitle, entityQuestion } = useMemo(() => {
    const type = game?.context?.content?.type;

    switch (type) {
      case "player":
        return {
          entityTitle: "Adivina el jugador",
          entityQuestion: "¿Quién es el jugador?",
        };

      case "coach":
        return {
          entityTitle: "Adivina el entrenador",
          entityQuestion: "¿Quién es el entrenador?",
        };

      case "club":
        return {
          entityTitle: "Adivina el club",
          entityQuestion: "¿Qué club es?",
        };

      case "nationalTeam":
        return {
          entityTitle: "Adivina la selección",
          entityQuestion: "¿Qué selección es?",
        };

      default:
        return {
          entityTitle: "Adivina la entidad",
          entityQuestion: "¿Cuál es la respuesta?",
        };
    }
  }, [game?.context?.content?.type]);

  // El mejor resultado de cada letra prevalece entre intentos.
  const letterStatus = useMemo(() => {
    const priority = {
      absent: 1,
      present: 2,
      correct: 3,
    };

    const map = Object.create(null);

    for (const attempt of attempts) {
      for (const item of attempt.evaluation || []) {
        const letter = String(item.letter ?? "").toUpperCase();
        const status = item.status;

        if (!letter || !(status in priority)) continue;

        const previous = map[letter];

        if (!previous || priority[status] > priority[previous]) {
          map[letter] = status;
        }
      }
    }

    return map;
  }, [attempts]);

  const getKeyColor = useCallback(
    (key) => {
      const status = letterStatus[key];

      switch (status) {
        case "correct":
          return "bg-green-500 text-white";

        case "present":
          return "bg-yellow-500 text-white";

        case "absent":
          return "bg-gray-500 text-white";

        default:
          return "bg-[var(--panel-button-bg)] text-black";
      }
    },
    [letterStatus],
  );

  const handleKey = useCallback(
    (key) => {
      if (gameOver) return;

      if (key === "ENTER") {
        dispatch({ type: "SUBMIT_GUESS" });
        return;
      }

      if (key === "BACKSPACE") {
        dispatch({ type: "REMOVE_LETTER" });
        return;
      }

      if (/^[A-ZÑ]$/.test(key)) {
        dispatch({
          type: "ADD_LETTER",
          payload: key,
        });
      }
    },
    [dispatch, gameOver],
  );

  // Teclado físico: letras, Enter y retroceso.
  useEffect(() => {
    const handler = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const key = event.key.toUpperCase();

      if (key === "ENTER") {
        event.preventDefault();
        handleKey("ENTER");
      } else if (key === "BACKSPACE") {
        handleKey("BACKSPACE");
      } else if (/^[A-ZÑ]$/.test(key)) {
        handleKey(key);
      }
    };

    window.addEventListener("keydown", handler);

    return () => {
      window.removeEventListener("keydown", handler);
    };
  }, [handleKey]);

  if (!word || typeof word !== "string") {
    return (
      <div className="p-4 text-red-500">
        Error: Wordle no recibió palabra válida
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col lg:flex-row overflow-hidden">
      {/* PANEL IZQUIERDO */}
      <div className="w-full lg:w-1/2 h-1/2 lg:h-full flex flex-col items-center justify-center bg-[var(--background)] px-4 sm:px-6 py-3 sm:py-4 space-y-2 sm:space-y-4">
        <div className="text-center space-y-1">
          <h1 className="text-base sm:text-xl md:text-2xl font-bold text-[var(--foreground)]">
            {entityTitle}
          </h1>

          <p className="text-[11px] sm:text-sm opacity-80">
            Intentos: {attempts.length}/{maxAttempts}
          </p>
        </div>

        <WordleGrid
          attempts={attempts}
          currentGuess={currentGuess}
          maxAttempts={maxAttempts}
          gameOver={gameOver}
          word={word}
        />
      </div>

      {/* PANEL DERECHO */}
      <div className="w-full lg:w-1/2 h-1/2 lg:h-full flex items-center justify-center bg-[var(--panel-bg)] px-4 sm:px-6 py-3 sm:py-4">
        <div className="w-full max-w-xl bg-[var(--panel-card-bg)] text-[var(--panel-card-text)] p-3 sm:p-5 rounded-xl shadow-lg space-y-3 sm:space-y-5 flex flex-col items-center">
          <div className="text-center space-y-1">
            <h2 className="text-base md:text-lg font-semibold">
              {entityQuestion}
            </h2>
          </div>

          <WordleKeyboard
            gameOver={gameOver}
            onKey={handleKey}
            getKeyColor={getKeyColor}
          />
        </div>
      </div>
    </div>
  );
}
