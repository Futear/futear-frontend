"use client";

import { useEffect, useMemo, useState } from "react";

import MoreOrLessGameScreen from "@/components/screens/MoreOrLessGameScreen";
import MoreOrLessHeader from "@/components/games/moreOrLess/MoreOrLessHeader";
import { getPlayerActionImage } from "@/hooks/game-logic/moreOrLess/helpers";

function buildPlayer(player) {
  if (!player) return null;

  const actionImage = getPlayerActionImage(player);

  // Nunca permitir jugadores sin actionImage.
  if (!actionImage) return null;

  return {
    ...player,
    displayName: player.shortName || player.fullName || player.name,
    actionImage,
  };
}

export function Playing({ game }) {
  const state = game?.state || {};

  const [animatedCount, setAnimatedCount] = useState(0);

  useEffect(() => {
    if (!state.isCountingAnimation) return;

    const targetValue = state.nextValue ?? 0;
    const steps = 30;
    const duration = 1200;
    const increment = targetValue / steps;

    let currentStep = 0;

    setAnimatedCount(0);

    const timer = setInterval(() => {
      currentStep++;

      const currentValue = Math.min(
        Math.round(increment * currentStep),
        targetValue,
      );

      setAnimatedCount(currentValue);

      if (currentStep >= steps) {
        clearInterval(timer);
        setAnimatedCount(targetValue);

        game.dispatch({
          type: "COUNT_ANIMATION_END",
        });
      }
    }, duration / steps);

    return () => clearInterval(timer);
  }, [state.isCountingAnimation, state.nextValue, game]);

  const leftPlayer = useMemo(
    () => buildPlayer(state.currentPlayer),
    [state.currentPlayer],
  );

  const rightPlayer = useMemo(
    () => buildPlayer(state.nextPlayer),
    [state.nextPlayer],
  );

  const queuedPlayer = useMemo(
    () => buildPlayer(state.queuedPlayer),
    [state.queuedPlayer],
  );

  const onGuess = (isHigher) => {
    if (state.isLocked) return;

    // Evitar responder si el jugador actual no es válido.
    if (!leftPlayer || !rightPlayer) return;

    game.dispatch({
      type: "SUBMIT_GUESS",
      payload: isHigher ? "higher" : "lower",
    });
  };

  return (
    <>
      <div
        className="
          absolute
          top-1/2
          left-1/2
          -translate-x-1/2
          -translate-y-1/2
          ml-0
          md:ml-[0.82rem]
          md:top-3
          md:-translate-y-0
          z-50
          mt-[56px]
          md:mt-[64px]
        "
      >
        <MoreOrLessHeader
          mode={game.mode}
          score={state.score}
          startedAt={state.startedAt}
          onTimeEnd={() =>
            game.dispatch({
              type: "TIME_END",
            })
          }
        />
      </div>

      <MoreOrLessGameScreen
        leftPlayer={leftPlayer}
        rightPlayer={rightPlayer}
        nextPlayer={queuedPlayer}
        score={state.score || 0}
        showRightPlayerStats={state.showRightPlayerStats}
        animatedCount={animatedCount}
        isCountingAnimation={state.isCountingAnimation}
        isCarouselAnimation={state.isCarouselAnimation}
        showFeedback={state.feedback}
        onGuess={onGuess}
        onCarouselAnimationEnd={() =>
          game.dispatch({
            type: "CAROUSEL_ANIMATION_END",
          })
        }
        statType={game?.context?.statConfig?.key || "goals"}
        carouselKey={`${leftPlayer?._id}-${rightPlayer?._id}-${queuedPlayer?._id}`}
      />
    </>
  );
}
