"use client";

import EndScreen from "@/components/screens/EndScreen";

const playerName = (player) =>
  player?.fullName || player?.shortName || player?.name || "Jugador";

const formatDate = (value) => {
  if (value == null) return "Actualidad";
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "—";
};

export default function OrderCareerEndScreen({ result, state, homeUrl }) {
  if (!state) return null;

  // El contenido recibido ya llega ordenado por fecha desde el validador del backend.
  const stages = Array.isArray(state.stages) ? state.stages : [];
  const finalResult = {
    win:
      typeof result === "boolean"
        ? result
        : typeof result?.win === "boolean"
          ? result.win
          : Boolean(state.gameWon),
    gameData: state,
  };

  return (
    <EndScreen
      result={finalResult}
      homeUrl={homeUrl}
      mobilePanelHeight={55}
      left={
        <div className="flex h-full w-full flex-col items-center gap-4 overflow-y-auto px-4 py-5">
          {state.player?.profileImage && (
            <img
              src={state.player.profileImage}
              alt=""
              className="h-20 w-20 shrink-0 rounded-full border-2 border-[var(--circle-border)] object-cover"
              loading="lazy"
            />
          )}
          <h3 className="text-center text-xl font-bold text-[var(--panel-title)]">
            {playerName(state.player)}
          </h3>
          <h4 className="text-center text-sm font-semibold text-[var(--panel-text)]">
            Trayectoria correcta
          </h4>
          <ol
            className="w-full max-w-xl space-y-2"
            aria-label="Trayectoria cronológica correcta"
          >
            {stages.map((stage, index) => (
              <li
                key={stage.stageId}
                className="flex items-center gap-3 rounded-lg border border-[var(--circle-border)] bg-[var(--panel-card-bg)] p-3"
              >
                <span className="w-6 shrink-0 font-bold text-[var(--panel-text)]">
                  {index + 1}
                </span>
                {stage.logoUrl ? (
                  <img
                    src={stage.logoUrl}
                    alt=""
                    className="h-9 w-9 shrink-0 object-contain"
                  />
                ) : null}
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold text-[var(--panel-text)]">
                    {stage.clubName}
                  </p>
                  <p className="text-xs text-[var(--panel-text)]">
                    {formatDate(stage.fromDate)} — {formatDate(stage.toDate)}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      }
      rightStats={
        <>
          <tr>
            <td className="py-2 font-semibold">Jugador</td>
            <td className="py-2 text-right">{playerName(state.player)}</td>
          </tr>
          <tr>
            <td className="py-2 font-semibold">Resultado</td>
            <td className="py-2 text-right">
              {state.gameWon ? "Victoria" : "Derrota"}
            </td>
          </tr>
          <tr>
            <td className="py-2 font-semibold">Etapas</td>
            <td className="py-2 text-right">{stages.length}</td>
          </tr>
          <tr>
            <td className="py-2 font-semibold">Comprobaciones</td>
            <td className="py-2 text-right">{state.checks ?? 0}</td>
          </tr>
          {state.gameMode === "lives" && (
            <tr>
              <td className="py-2 font-semibold">Vidas restantes</td>
              <td className="py-2 text-right">{state.lives ?? 0}</td>
            </tr>
          )}
        </>
      }
    />
  );
}
