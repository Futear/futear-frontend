"use client";

import { useState } from "react";
import { getCurrentDate } from "@/lib/date/currentDate";

export default function DebugDatePanel() {
  const [currentDate, setCurrentDate] = useState(getCurrentDate());

  const [expanded, setExpanded] = useState(false);

  const [inputValue, setInputValue] = useState(() =>
    formatForInput(getCurrentDate()),
  );

  function formatForInput(date) {
    const pad = (n) => n.toString().padStart(2, "0");

    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
      date.getDate(),
    )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function save(date) {
    localStorage.setItem("debug-date", date.toISOString());

    setCurrentDate(date);
    setInputValue(formatForInput(date));

    location.reload();
  }

  function add({ days = 0, hours = 0, minutes = 0 }) {
    const next = new Date(currentDate);

    next.setDate(next.getDate() + days);
    next.setHours(next.getHours() + hours);
    next.setMinutes(next.getMinutes() + minutes);

    save(next);
  }

  return (
    <div className="fixed bottom-4 right-4 z-[9999] w-[340px] rounded-lg border border-neutral-700 bg-black text-white shadow-xl">
      <button
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-neutral-900"
      >
        <div>
          <div className="text-xs opacity-70">Debug Date</div>

          <div className="text-sm font-semibold">
            {currentDate.toLocaleString()}
          </div>
        </div>

        <div className="text-lg">{expanded ? "▾" : "▸"}</div>
      </button>

      {expanded && (
        <div className="border-t border-neutral-700 p-4">
          <div className="mb-4 space-y-2">
            <input
              type="datetime-local"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              className="w-full rounded border border-neutral-700 bg-neutral-900 px-2 py-2 text-sm text-white"
            />

            <button
              className="w-full rounded bg-blue-600 py-2 text-sm font-medium hover:bg-blue-500"
              onClick={() => {
                if (!inputValue) return;

                save(new Date(inputValue));
              }}
            >
              Aplicar fecha
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              className="rounded bg-neutral-700 px-2 py-1 text-xs hover:bg-neutral-600"
              onClick={() => add({ minutes: -1 })}
            >
              -1 min
            </button>

            <button
              className="rounded bg-neutral-700 px-2 py-1 text-xs hover:bg-neutral-600"
              onClick={() => add({ minutes: 1 })}
            >
              +1 min
            </button>

            <button
              className="rounded bg-neutral-700 px-2 py-1 text-xs hover:bg-neutral-600"
              onClick={() => add({ hours: -1 })}
            >
              -1 h
            </button>

            <button
              className="rounded bg-neutral-700 px-2 py-1 text-xs hover:bg-neutral-600"
              onClick={() => add({ hours: 1 })}
            >
              +1 h
            </button>

            <button
              className="rounded bg-neutral-700 px-2 py-1 text-xs hover:bg-neutral-600"
              onClick={() => add({ days: -1 })}
            >
              -1 día
            </button>

            <button
              className="rounded bg-neutral-700 px-2 py-1 text-xs hover:bg-neutral-600"
              onClick={() => add({ days: 1 })}
            >
              +1 día
            </button>

            <button
              className="rounded bg-neutral-700 px-2 py-1 text-xs hover:bg-neutral-600"
              onClick={() => add({ days: 7 })}
            >
              +7 días
            </button>

            <button
              className="rounded bg-neutral-700 px-2 py-1 text-xs hover:bg-neutral-600"
              onClick={() => add({ days: 30 })}
            >
              +30 días
            </button>

            <button
              className="rounded bg-red-600 px-2 py-1 text-xs hover:bg-red-500"
              onClick={() => {
                localStorage.removeItem("debug-date");
                location.reload();
              }}
            >
              Hoy real
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
