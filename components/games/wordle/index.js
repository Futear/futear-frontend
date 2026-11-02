"use client";

import WordleGameScreen from "./WordleGameScreen";
import WordleGrid from "./WordleGrid";
import EndScreen from "@/components/screens/EndScreen";

export function Playing({ game }) {
  return <WordleGameScreen game={game} />;
}

export function End({ result, state, homeUrl }) {
  // Combina el resultado final con el estado actual.
  // entity, meta, type y stats pueden venir de result.gameData.
  const data = {
    ...(result?.gameData || {}),
    ...(state || {}),
  };

  const type = data.type;
  const entity = data.entity || null;
  const meta = data.meta || {};
  const stats = data.stats || {};

  const safeWord = data.word ?? "";
  const safeAttempts = data.attempts ?? [];
  const maxAttempts = data.maxAttempts ?? 6;

  const isPlayer = type === "player";
  const isClub = type === "club";
  const isNational = type === "nationalTeam";

  const displayName =
    meta.displayName ||
    meta.shortName ||
    entity?.shortName ||
    entity?.fullName ||
    entity?.name ||
    "-";

  const confederation = meta.confederation || "-";
  const fifaRanking = meta.fifaRanking ?? "-";
  const code = meta.code || "-";

  const image =
    meta.image ||
    entity?.profileImage ||
    entity?.logo ||
    entity?.logoUrl ||
    entity?.flagImage ||
    null;

  const country = meta.country;
  const positions = meta.positions || [];
  const nationalities = meta.nationalities || [];

  // Estadísticas de la partida.
  const won = data.won ?? data.gameWon ?? false;
  const attemptsUsed = safeAttempts.filter(
    (attempt) => attempt != null && attempt !== "",
  ).length;

  const modeName = data.modeName || data.modeLabel || data.mode || "Wordle";

  const resultLabel = won ? "Victoria" : "Derrota";

  return (
    <EndScreen
      result={result}
      homeUrl={homeUrl}
      mobilePanelHeight={50}
      left={
        <div className="flex flex-col items-center gap-4">
          {image && (
            <img
              src={image}
              alt={displayName}
              className={`w-20 h-20 shadow-lg rounded-md ${
                isPlayer ? "object-cover" : "object-contain"
              }`}
            />
          )}

          <WordleGrid
            attempts={safeAttempts}
            currentGuess=""
            maxAttempts={maxAttempts}
            gameOver
            word={safeWord}
          />
        </div>
      }
      rightStats={
        <>
          {/* Entidad descubierta */}
          <tr>
            <td className="py-2 font-semibold">
              {isClub ? "Club" : isNational ? "Selección" : "Jugador"}
            </td>

            <td className="py-2 text-right">
              {isNational && code !== "-" && (
                <img
                  src={`https://flagcdn.com/${code.toLowerCase()}.svg`}
                  alt={displayName}
                  className="inline-block w-4 h-4 mr-2"
                />
              )}

              {displayName}
            </td>
          </tr>

          {/* Confederación */}
          {(isNational || isClub) && meta.confederation && (
            <tr>
              <td className="py-2 font-semibold">Confederación</td>
              <td className="py-2 text-right">{confederation}</td>
            </tr>
          )}

          {/* Ranking FIFA */}
          {isNational && meta.fifaRanking != null && (
            <tr>
              <td className="py-2 font-semibold">Ranking FIFA</td>
              <td className="py-2 text-right">{fifaRanking}</td>
            </tr>
          )}

          {/* País del club */}
          {isClub && country && (
            <tr>
              <td className="py-2 font-semibold">País</td>
              <td className="py-2 text-right">
                <div className="flex items-center justify-end gap-2">
                  {country.flagImage && (
                    <img
                      src={country.flagImage}
                      alt={country.name || ""}
                      className="w-4 h-4"
                    />
                  )}
                  {country.name || country}
                </div>
              </td>
            </tr>
          )}

          {/* Posiciones */}
          {isPlayer && positions.length > 0 && (
            <tr>
              <td className="py-2 font-semibold">Posición</td>
              <td className="py-2 text-right">{positions.join(", ")}</td>
            </tr>
          )}

          {/* Nacionalidades */}
          {isPlayer && nationalities.length > 0 && (
            <tr>
              <td className="py-2 font-semibold">
                Nacionalidad{nationalities.length > 1 ? "es" : ""}
              </td>

              <td className="py-2 text-right">
                <div className="flex justify-end gap-1 flex-wrap">
                  {nationalities.map((nationality, index) => (
                    <div
                      key={`${nationality.code || nationality.name || index}-${index}`}
                      className="flex items-center gap-1"
                    >
                      {nationality.flagImage && (
                        <img
                          src={nationality.flagImage}
                          alt={nationality.name || ""}
                          className="w-4 h-4"
                        />
                      )}
                      <span>{nationality.name || nationality}</span>
                    </div>
                  ))}
                </div>
              </td>
            </tr>
          )}

          {/* Club actual */}
          {isPlayer && meta.club && (
            <tr>
              <td className="py-2 font-semibold">Club</td>
              <td className="py-2 text-right">
                {meta.club?.name || meta.club}
              </td>
            </tr>
          )}

          {/* Estadísticas históricas del jugador */}
          {isPlayer && stats.goals != null && (
            <tr>
              <td className="py-2 font-semibold">Goles</td>
              <td className="py-2 text-right">{stats.goals}</td>
            </tr>
          )}

          {isPlayer && stats.appearances != null && (
            <tr>
              <td className="py-2 font-semibold">Partidos</td>
              <td className="py-2 text-right">{stats.appearances}</td>
            </tr>
          )}

          {isPlayer && stats.assists != null && (
            <tr>
              <td className="py-2 font-semibold">Asistencias</td>
              <td className="py-2 text-right">{stats.assists}</td>
            </tr>
          )}

          {/* Estadísticas de la partida */}
          <tr>
            <td className="py-2 font-semibold">Modo</td>
            <td className="py-2 text-right">{modeName}</td>
          </tr>

          <tr>
            <td className="py-2 font-semibold">Intentos</td>
            <td className="py-2 text-right">
              {attemptsUsed} / {maxAttempts}
            </td>
          </tr>
        </>
      }
    />
  );
}
