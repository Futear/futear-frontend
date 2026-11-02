"use client";

import { Trophy, Clock } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

export default function MoreOrLessHeader({
  mode,
  score,
  target = 20,
  startedAt,
  onTimeEnd,
}) {
  const [currentTime, setCurrentTime] = useState(Date.now());

  const endedRef = useRef(false);

  /* =========================
     TIMER UPDATE
  ========================= */

  useEffect(() => {
    if (mode?.type !== "time") return;

    const interval = setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);

    return () => clearInterval(interval);
  }, [mode?.type]);

  /* =========================
     REMAINING TIME
  ========================= */

  const remaining = useMemo(() => {
    if (mode?.type !== "time") return null;

    if (!startedAt) {
      return mode.baseValue ?? 60;
    }

    const elapsed = Math.floor((currentTime - startedAt) / 1000);

    return Math.max(0, (mode.baseValue ?? 60) - elapsed);
  }, [mode, currentTime, startedAt]);

  /* =========================
     AUTO END
  ========================= */

  useEffect(() => {
    if (mode?.type !== "time") return;

    if (remaining > 0) {
      endedRef.current = false;
      return;
    }

    if (endedRef.current) return;

    endedRef.current = true;

    onTimeEnd?.();
  }, [remaining, mode?.type, onTimeEnd]);

  if (!mode) return null;

  return (
    <div className="flex gap-3">
      {/* SCORE */}
      <div
        className="
          px-4
          py-2
          rounded-full
          shadow-lg
          flex
          items-center
          gap-2
        "
        style={{
          backgroundColor: "var(--mol-pill-bg-primary)",
          color: "var(--mol-pill-text)",
        }}
      >
        <Trophy className="h-5 w-5" />

        <span className="font-bold text-sm md:text-lg">
          {score}
          {mode.type !== "time" && ` / ${target}`}
        </span>
      </div>

      {/* TIME */}
      {mode.type === "time" && (
        <div
          className="
            px-4
            py-2
            rounded-full
            shadow-lg
            flex
            items-center
            gap-2
          "
          style={{
            backgroundColor: "var(--mol-pill-bg-secondary)",
            color: "var(--mol-pill-text)",
          }}
        >
          <Clock className="h-5 w-5" />

          <span className="font-bold text-sm md:text-lg">
            {Math.floor(remaining / 60)}:
            {String(remaining % 60).padStart(2, "0")}
          </span>
        </div>
      )}
    </div>
  );
}
