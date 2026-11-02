function normalize(str) {
  return (
    String(str ?? "")
      // Conserva la Ñ como una letra distinta de la N.
      .replace(/ñ/gi, "\uE000")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\uE000/g, "Ñ")
      .replace(/\s/g, "")
      .toUpperCase()
  );
}

function evaluate(guess, word) {
  const g = normalize(guess);
  const w = normalize(word);

  const result = g.split("").map((letter, index) => ({
    letter: guess[index] ?? letter,
    status: "absent",
  }));

  // Cuenta cuántas apariciones de cada letra existen.
  const remaining = Object.create(null);

  for (const letter of w) {
    remaining[letter] = (remaining[letter] || 0) + 1;
  }

  // Primera pasada: reservar las letras verdes.
  for (let i = 0; i < g.length; i++) {
    if (g[i] === w[i]) {
      result[i].status = "correct";
      remaining[g[i]]--;
    }
  }

  // Segunda pasada: asignar amarillos solo si quedan
  // apariciones de esa letra disponibles.
  for (let i = 0; i < g.length; i++) {
    if (result[i].status === "correct") continue;

    const letter = g[i];

    if ((remaining[letter] || 0) > 0) {
      result[i].status = "present";
      remaining[letter]--;
    }
  }

  return result;
}

export const wordleLogic = {
  setup: ({ content }) => {
    const words = Array.isArray(content?.words) ? content.words : [];

    const unifiedWord = words.join(" ");

    return {
      state: {
        word: unifiedWord,
        words,
        attempts: [],
        currentGuess: "",
        maxAttempts: 6,
        gameOver: false,
        gameWon: false,
      },
      context: { content },
    };
  },

  resolver: ({ action, state, context }) => {
    if (state.gameOver) return null;

    const targetLength = normalize(state.word).length;

    switch (action.type) {
      case "ADD_LETTER": {
        const letter = String(action.payload ?? "").toUpperCase();

        if (!/^[A-ZÑ]$/.test(letter)) return null;

        if (normalize(state.currentGuess).length >= targetLength) {
          return null;
        }

        return {
          state: {
            ...state,
            currentGuess: state.currentGuess + letter,
          },
        };
      }

      case "REMOVE_LETTER": {
        if (!state.currentGuess.length) return null;

        return {
          state: {
            ...state,
            currentGuess: state.currentGuess.slice(0, -1),
          },
        };
      }

      case "SUBMIT_GUESS": {
        if (normalize(state.currentGuess).length !== targetLength) {
          return null;
        }

        const evalRes = evaluate(state.currentGuess, state.word);

        const attempts = [
          ...state.attempts,
          {
            guess: state.currentGuess.toUpperCase(),
            evaluation: evalRes,
          },
        ];

        const won = normalize(state.currentGuess) === normalize(state.word);

        const lost = attempts.length >= state.maxAttempts;

        if (!won && !lost) {
          return {
            state: {
              ...state,
              attempts,
              currentGuess: "",
            },
          };
        }

        const content = context?.content;
        const type = content?.type;

        let entity = null;
        let meta = {};
        let stats = {};

        if (type === "player") {
          entity = content.player ?? null;

          meta = {
            displayName: content.player?.fullName,
            image: content.player?.profileImage,
            positions: content.player?.positions || [],
            nationalities: content.player?.nationalities || [],
            club: content.player?.currentClub ?? null,
          };

          stats = content.player?.stats ?? {};
        }

        if (type === "club") {
          entity = content.club ?? null;

          meta = {
            displayName: content.club?.name,
            image: content.club?.logo,
            country: content.club?.country,
            confederation: content.club?.confederation,
          };
        }

        if (type === "nationalTeam") {
          entity = content.nationalTeam ?? null;

          meta = {
            displayName: content.nationalTeam?.name,
            image:
              content.nationalTeam?.logo || content.nationalTeam?.flagImage,
            country: content.nationalTeam?.country?.name,
            confederation: content.nationalTeam?.confederation,
            fifaRanking: content.nationalTeam?.fifaRanking,
            code: content.nationalTeam?.country?.code,
          };
        }

        return {
          phase: "END",

          state: {
            ...state,
            attempts,
            currentGuess: "",
            gameOver: true,
            gameWon: won,
          },

          result: {
            win: won,

            gameData: {
              attempts,
              word: state.word,
              words: state.words,
              maxAttempts: state.maxAttempts,
              won,
              type,
              entity,
              stats,
              meta,
            },
          },
        };
      }

      default:
        return null;
    }
  },
};
