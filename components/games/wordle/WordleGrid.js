"use client";

export default function WordleGrid({
  attempts = [],
  currentGuess = "",
  maxAttempts = 6,
  gameOver = false,
  word = "",
}) {
  const GAP_MOBILE = 4;
  const GAP_DESKTOP = 8;

  const WORD_SPACE_MOBILE = 8;
  const WORD_SPACE_DESKTOP = 12;

  const MAX_CELL_MOBILE = 24;
  const MAX_CELL_DESKTOP = 52;

  const words = String(word).split(" ");
  const wordChars = words.join("").split("");

  const splitIndexes = [];
  let accumulated = 0;

  words.forEach((item, index) => {
    accumulated += item.length;

    if (index < words.length - 1) {
      splitIndexes.push(accumulated);
    }
  });

  const getEvaluatedStyles = (status) => {
    switch (status) {
      case "correct":
        return "bg-green-500 border-green-500 text-white";

      case "present":
        return "bg-yellow-500 border-yellow-500 text-white";

      case "absent":
        return "bg-gray-500 border-gray-500 text-white";

      default:
        return "bg-gray-200 dark:bg-gray-700 border-gray-400 text-gray-900 dark:text-white";
    }
  };

  function buildRow(guess = "", evaluation = []) {
    const letters = String(guess).split("");

    const columns = [];

    wordChars.forEach((_, index) => {
      columns.push(
        `minmax(0, clamp(${MAX_CELL_MOBILE}px, 6vw, ${MAX_CELL_DESKTOP}px))`,
      );

      if (splitIndexes.includes(index + 1)) {
        columns.push(
          `clamp(${WORD_SPACE_MOBILE}px, 2vw, ${WORD_SPACE_DESKTOP}px)`,
        );
      }
    });

    return (
      <div
        className="grid w-full justify-center"
        style={{
          gridTemplateColumns: columns.join(" "),
          gap: `clamp(${GAP_MOBILE}px, 1vw, ${GAP_DESKTOP}px)`,
        }}
      >
        {wordChars.map((_, index) => {
          const letter = letters[index] || "";
          const evalItem = evaluation[index];

          return (
            <div key={index} className="contents">
              <div
                className={`
                  border-2
                  w-full
                  aspect-square
                  flex items-center justify-center
                  font-bold uppercase
                  text-[10px] max-sm:leading-[10px] sm:text-sm md:text-base
                  ${getEvaluatedStyles(evalItem?.status)}
                `}
              >
                {letter}
              </div>

              {splitIndexes.includes(index + 1) && <div />}
            </div>
          );
        })}
      </div>
    );
  }

  const rows = [];

  // Intentos enviados.
  attempts.slice(0, maxAttempts).forEach((attempt, index) => {
    rows.push(
      <div key={`attempt-${index}`}>
        {buildRow(attempt.guess, attempt.evaluation)}
      </div>,
    );
  });

  // Fila editable.
  if (!gameOver && attempts.length < maxAttempts) {
    rows.push(<div key="current">{buildRow(currentGuess)}</div>);
  }

  // Filas vacías restantes.
  const remainingRows = Math.max(
    0,
    maxAttempts - attempts.length - (gameOver ? 0 : 1),
  );

  for (let index = 0; index < remainingRows; index++) {
    rows.push(<div key={`empty-${index}`}>{buildRow()}</div>);
  }

  return (
    <div className="space-y-2 sm:space-y-3 w-full max-w-lg mx-auto">{rows}</div>
  );
}
