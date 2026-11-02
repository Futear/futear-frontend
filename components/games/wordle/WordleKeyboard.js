"use client";

import { Delete } from "lucide-react";

const KEYBOARD_ROWS = [
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L", "Ñ"],
  ["ENTER", "Z", "X", "C", "V", "B", "N", "M", "BACKSPACE"],
];

export default function WordleKeyboard({ gameOver, onKey, getKeyColor }) {
  return (
    <div className="w-full max-w-md lg:max-w-[480px] mx-auto space-y-2">
      {KEYBOARD_ROWS.map((row) => (
        <div key={row.join("-")} className="flex w-full gap-1 sm:gap-2">
          {row.map((key) => {
            const isSpecial = key === "ENTER" || key === "BACKSPACE";

            return (
              <button
                key={key}
                type="button"
                disabled={gameOver}
                onClick={() => onKey(key)}
                aria-label={
                  key === "BACKSPACE"
                    ? "Borrar última letra"
                    : key === "ENTER"
                      ? "Enviar intento"
                      : key
                }
                className={`
                  ${isSpecial ? "flex-[1.45] min-w-0" : "flex-1 min-w-0"}

                  h-11
                  sm:h-12
                  lg:h-12

                  rounded-md
                  font-bold
                  transition-all
                  active:scale-95
                  disabled:opacity-50
                  disabled:cursor-not-allowed

                  flex
                  items-center
                  justify-center

                  ${
                    isSpecial
                      ? "text-[11px] sm:text-xs lg:text-xs"
                      : "text-base sm:text-lg lg:text-lg"
                  }

                  ${getKeyColor(key)}
                `}
              >
                {key === "BACKSPACE" ? (
                  <Delete className="h-6 w-6 sm:h-7 sm:w-7 lg:h-7 lg:w-7" />
                ) : (
                  key
                )}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
