"use client";

import { CheckCircle, XCircle, ChevronUp, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { getPlayerStatValue } from "@/hooks/game-logic/moreOrLess/helpers";

export default function MoreOrLessGameScreen({
  leftPlayer,
  rightPlayer,
  nextPlayer,
  showRightPlayerStats,
  animatedCount,
  isCountingAnimation,
  isCarouselAnimation,
  showFeedback,
  onGuess,
  onCarouselAnimationEnd,
  statType,
  carouselKey,
}) {
  const getStatValue = (player) => {
    return getPlayerStatValue(player, statType);
  };

  const getStatLabel = () => {
    return statType === "goals" ? "Goles" : "Partidos";
  };

  const renderPlayerImage = (player, className = "w-full h-full") => {
    if (!player?.actionImage) return null;

    return (
      <img
        src={player.actionImage}
        alt={player.displayName || "Jugador"}
        className={cn("object-cover object-top", className)}
        loading="lazy"
        decoding="async"
      />
    );
  };

  return (
    <>
      <div className="h-full flex flex-col md:flex-row relative overflow-hidden">
        <div
          key={carouselKey}
          className="w-full h-full relative flex flex-col md:flex-row"
        >
          {/* Jugador izquierdo */}
          <div
            className={cn(
              "absolute top-0 left-0 w-full h-1/2 md:w-1/2 md:h-full transition-transform duration-700 ease-in-out",
              isCarouselAnimation
                ? "-translate-y-full md:translate-y-0 md:-translate-x-full"
                : "translate-y-0 md:translate-x-0",
            )}
            style={{ zIndex: 10 }}
          >
            {leftPlayer?.actionImage && (
              <>
                <div className="absolute inset-0 z-0">
                  {renderPlayerImage(leftPlayer)}
                </div>

                <div className="absolute inset-0 bg-[var(--mol-overlay-bg)] opacity-[var(--mol-overlay-opacity)] z-10" />

                <div className="relative z-20 h-full flex flex-col justify-center p-6 text-center text-[var(--mol-text)]">
                  <h2 className="text-xl sm:text-3xl font-bold mb-1 sm:mb-2 drop-shadow-lg">
                    {leftPlayer.displayName}
                  </h2>

                  <div className="text-center mb-8">
                    <h3 className="text-sm sm:text-lg font-semibold mb-1 sm:mb-2">
                      {getStatLabel()}
                    </h3>

                    <p className="text-3xl sm:text-5xl font-bold">
                      {getStatValue(leftPlayer)}
                    </p>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Jugador derecho */}
          <div
            className={cn(
              "absolute top-1/2 left-0 w-full h-1/2 md:w-1/2 md:h-full md:top-0 md:left-1/2 transition-transform duration-700 ease-in-out",
              isCarouselAnimation
                ? "-translate-y-full md:translate-y-0 md:-translate-x-full"
                : "translate-y-0 md:translate-x-0",
            )}
            style={{ zIndex: 20 }}
            onTransitionEnd={() => {
              if (isCarouselAnimation) onCarouselAnimationEnd();
            }}
          >
            {rightPlayer?.actionImage && (
              <>
                <div className="absolute inset-0 z-0">
                  {renderPlayerImage(rightPlayer)}
                </div>

                <div className="absolute inset-0 bg-[var(--mol-overlay-bg)] opacity-[var(--mol-overlay-opacity)] z-10" />

                <div className="relative z-20 h-full flex flex-col justify-center items-center p-6 text-[var(--mol-text)]">
                  <h2 className="text-xl sm:text-3xl font-bold mb-1 sm:mb-2 drop-shadow-lg">
                    {rightPlayer.displayName}
                  </h2>

                  {showRightPlayerStats ? (
                    <div className="text-center mb-8">
                      <h3 className="text-sm sm:text-lg font-semibold mb-1 sm:mb-2">
                        {getStatLabel()}
                      </h3>

                      <p
                        className={`text-3xl sm:text-5xl font-bold transition-transform duration-500 ${
                          isCountingAnimation ? "scale-110" : "scale-100"
                        }`}
                      >
                        {animatedCount}
                      </p>
                    </div>
                  ) : (
                    <div className="text-center">
                      <p className="mb-7 text-sm sm:text-lg font-semibold drop-shadow-lg">
                        ¿Tiene más o menos {getStatLabel().toLowerCase()}?
                      </p>

                      <div className="grid grid-cols-2 gap-4">
                        <button
                          className="px-4 py-3 rounded-lg sm:px-6 sm:py-4 transition-all duration-300 font-bold text-sm sm:text-lg bg-[var(--mol-button-bg)] text-[var(--mol-button-text)] hover:bg-[var(--mol-button-bg-hover)] hover:scale-105 cursor-pointer z-30 relative"
                          onClick={() => onGuess(true)}
                        >
                          <div className="flex items-center justify-center">
                            <ChevronUp className="mr-2 h-4 w-4 sm:h-6 sm:w-6" />
                            Más
                          </div>
                        </button>

                        <button
                          className="px-4 py-3 rounded-lg sm:px-6 sm:py-4 transition-all duration-300 font-bold text-sm sm:text-lg bg-[var(--mol-button-bg)] text-[var(--mol-button-text)] hover:bg-[var(--mol-button-bg-hover)] hover:scale-105 cursor-pointer z-30 relative"
                          onClick={() => onGuess(false)}
                        >
                          <div className="flex items-center justify-center">
                            <ChevronDown className="mr-2 h-4 w-4 sm:h-6 sm:w-6" />
                            Menos
                          </div>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Próximo jugador */}
          {nextPlayer?.actionImage && (
            <div
              className={cn(
                "absolute top-full left-0 w-full h-1/2 md:w-1/2 md:h-full md:top-0 md:left-full transition-transform duration-700 ease-in-out",
                isCarouselAnimation
                  ? "-translate-y-full md:translate-y-0 md:-translate-x-full"
                  : "translate-y-0 md:translate-x-0",
              )}
              style={{ zIndex: 30 }}
            >
              <div className="absolute inset-0">
                {renderPlayerImage(nextPlayer)}
              </div>

              <div
                className="absolute inset-0 z-10"
                style={{
                  backgroundColor: "var(--mol-overlay-bg)",
                  opacity: "var(--mol-overlay-opacity)",
                }}
              />

              <div
                className="relative z-20 h-full flex flex-col justify-center items-center p-6 text-center"
                style={{ color: "var(--mol-text)" }}
              >
                <h2 className="text-xl sm:text-3xl font-bold mb-1 sm:mb-2 drop-shadow-lg">
                  {nextPlayer.displayName}
                </h2>

                <p className="mb-7 text-sm sm:text-lg font-semibold drop-shadow-lg text-[var(--mol-subtext)]">
                  ¿Tiene más o menos {getStatLabel().toLowerCase()}?
                </p>

                <div className="grid grid-cols-2 gap-4">
                  <button
                    className="px-4 py-3 rounded-lg sm:px-6 sm:py-4 font-bold text-sm sm:text-lg bg-[var(--mol-button-bg)] text-[var(--mol-button-text)] hover:bg-[var(--mol-button-bg-hover)] opacity-[var(--mol-button-disabled-opacity)]"
                    disabled
                  >
                    <div className="flex items-center justify-center">
                      <ChevronUp className="mr-2 h-4 w-4 sm:h-6 sm:w-6" />
                      Más
                    </div>
                  </button>

                  <button
                    className="px-4 py-3 rounded-lg sm:px-6 sm:py-4 font-bold text-sm sm:text-lg bg-[var(--mol-button-bg)] text-[var(--mol-button-text)] hover:bg-[var(--mol-button-bg-hover)] opacity-[var(--mol-button-disabled-opacity)]"
                    disabled
                  >
                    <div className="flex items-center justify-center">
                      <ChevronDown className="mr-2 h-4 w-4 sm:h-6 sm:w-6" />
                      Menos
                    </div>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {showFeedback?.show && (
        <div className="fixed inset-0 flex items-center justify-center z-20 pointer-events-none mb-10">
          <div
            className="px-4 py-3 rounded-xl flex items-center gap-2 shadow-lg scale-110 text-sm"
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
    </>
  );
}
