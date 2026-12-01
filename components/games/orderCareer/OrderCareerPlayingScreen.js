"use client";

import { useCallback, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowDownUp,
  Check,
  GripVertical,
  Shield,
  UserRound,
} from "lucide-react";

import GameModeIndicator from "@/components/GameModeIndicator";

/* =========================================================
   HELPERS
========================================================= */

function getName(player) {
  return player?.fullName || player?.shortName || player?.name || "Jugador";
}

function readCards(state) {
  if (!Array.isArray(state?.stages) || !Array.isArray(state?.orderedStageIds)) {
    return null;
  }

  const byId = new Map(state.stages.map((stage) => [stage.stageId, stage]));

  if (
    byId.size !== state.stages.length ||
    state.orderedStageIds.length !== state.stages.length
  ) {
    return null;
  }

  const cards = state.orderedStageIds.map((id) => byId.get(id));

  if (
    cards.some((card) => !card) ||
    new Set(state.orderedStageIds).size !== cards.length
  ) {
    return null;
  }

  return cards;
}

/* =========================================================
   COMPONENT
========================================================= */

export default function OrderCareerPlayingScreen({ game }) {
  const state = game?.state;
  const dispatch = game?.dispatch;
  const mode = game?.mode;

  const [selectedId, setSelectedId] = useState(null);
  const [draggingId, setDraggingId] = useState(null);

  const dragIdRef = useRef(null);

  const cards = readCards(state);

  const gameOver = Boolean(state?.gameOver);
  const locked = !state || !dispatch || gameOver;

  const checks = Number(state?.checks) || 0;

  /* =========================================================
     MOVE
  ========================================================= */

  const move = useCallback(
    (from, to) => {
      if (
        locked ||
        !cards ||
        from < 0 ||
        to < 0 ||
        from >= cards.length ||
        to >= cards.length ||
        from === to
      ) {
        return;
      }

      dispatch({
        type: "MOVE",
        payload: { from, to },
      });

      setSelectedId(null);
    },
    [dispatch, locked, cards],
  );

  /* =========================================================
     SWAP
  ========================================================= */

  const swap = useCallback(
    (from, to) => {
      if (
        locked ||
        !cards ||
        from < 0 ||
        to < 0 ||
        from >= cards.length ||
        to >= cards.length ||
        from === to
      ) {
        return;
      }

      dispatch({
        type: "SWAP",
        payload: { from, to },
      });

      setSelectedId(null);
    },
    [dispatch, locked, cards],
  );

  /* =========================================================
     SELECT TWO CARDS
  ========================================================= */

  const selectCard = useCallback(
    (id, index) => {
      if (locked || !cards) return;

      if (selectedId === id) {
        setSelectedId(null);
        return;
      }

      const previousIndex = cards.findIndex(
        (card) => card.stageId === selectedId,
      );

      if (previousIndex >= 0) {
        swap(previousIndex, index);
      } else {
        setSelectedId(id);
      }
    },
    [locked, cards, selectedId, swap],
  );

  /* =========================================================
     DRAG & DROP
  ========================================================= */

  const onDragStart = useCallback(
    (event, id) => {
      if (locked) {
        event.preventDefault();
        return;
      }

      dragIdRef.current = id;
      setDraggingId(id);

      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", id);
    },
    [locked],
  );

  const onDrop = useCallback(
    (event, targetIndex) => {
      event.preventDefault();

      const id = dragIdRef.current;

      dragIdRef.current = null;
      setDraggingId(null);

      if (!id || !cards || locked) return;

      const fromIndex = cards.findIndex((card) => card.stageId === id);

      move(fromIndex, targetIndex);
    },
    [cards, locked, move],
  );

  const onDragEnd = useCallback(() => {
    dragIdRef.current = null;
    setDraggingId(null);
  }, []);

  /* =========================================================
     SUBMIT
  ========================================================= */

  const handleSubmit = useCallback(() => {
    if (locked || !cards) return;

    setSelectedId(null);

    dispatch({
      type: "SUBMIT",
    });
  }, [locked, cards, dispatch]);

  /* =========================================================
     TIME END
  ========================================================= */

  const handleTimeEnd = useCallback(() => {
    if (!dispatch || gameOver) return;

    dispatch({
      type: "TIME_END",
    });
  }, [dispatch, gameOver]);

  /* =========================================================
     GUARDS
  ========================================================= */

  if (!state || !dispatch || !cards) {
    return null;
  }

  const player = state.player;
  const playerName = getName(player);

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <div
      className="
        flex h-full w-full min-h-0 flex-col
        overflow-hidden
        bg-[var(--background)]
        lg:flex-row
      "
    >
      {/* =====================================================
          LEFT PANEL — CAREER BOARD
      ===================================================== */}

      <section
        aria-label="Ordenar trayectoria"
        className="
          flex h-[60%] min-h-0 w-full flex-col
          items-center justify-center
          overflow-hidden
          px-3 py-2
          sm:px-5 sm:py-4
          lg:h-full lg:w-1/2 lg:px-6 lg:py-6
        "
      >
        <div
          className="
            flex min-h-0 w-full max-w-[520px]
            flex-col
          "
        >
          {/* BOARD HEADER */}

          <div className="mb-2 shrink-0 text-center sm:mb-4">
            <div
              className="
                mb-1 flex items-center justify-center gap-2
                text-[var(--panel-title)]
              "
            >
              <ArrowDownUp
                className="h-4 w-4 sm:h-5 sm:w-5"
                aria-hidden="true"
              />

              <h2
                className="
                  text-lg font-black tracking-tight
                  sm:text-xl lg:text-2xl
                "
              >
                Ordená la trayectoria
              </h2>
            </div>

            <p
              className="
                text-xs text-[var(--panel-text)]
                sm:text-sm
              "
            >
              Del primer club al último
            </p>
          </div>

          {/* SCROLLABLE BOARD */}

          <div
            className="
              career-scroll min-h-0 flex-1
              overflow-y-auto overflow-x-hidden
              overscroll-contain
              pr-1
            "
          >
            <ol
              aria-label="Clubes en el orden elegido"
              className="flex flex-col gap-1.5 py-1 sm:gap-2"
            >
              {cards.map((stage, index) => {
                const selected = selectedId === stage.stageId;

                const dragging = draggingId === stage.stageId;

                const clubName = stage.clubName || "Club";

                return (
                  <li
                    key={stage.stageId}
                    draggable={!locked}
                    onDragStart={(event) => onDragStart(event, stage.stageId)}
                    onDragOver={(event) => {
                      if (!locked) {
                        event.preventDefault();
                        event.dataTransfer.dropEffect = "move";
                      }
                    }}
                    onDrop={(event) => onDrop(event, index)}
                    onDragEnd={onDragEnd}
                    className={[
                      "group relative",
                      "flex min-h-[54px] items-center",
                      "gap-2 sm:gap-3",
                      "rounded-xl sm:rounded-2xl",
                      "border-2",
                      "px-2 py-1.5 sm:px-3 sm:py-2",
                      "bg-[var(--panel-card-bg)]",
                      "shadow-sm",
                      "transition-all duration-150",
                      "focus-within:ring-1",
                      "focus-within:ring-[var(--panel-button-bg)]",
                      !locked && "cursor-grab active:cursor-grabbing",
                      selected
                        ? "border-[var(--panel-button-bg)] ring-1 ring-[var(--panel-button-bg)]"
                        : "border-[var(--circle-border)]",
                      dragging && "opacity-40 scale-[0.98]",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    {/* POSITION */}

                    <div
                      className="
                        flex h-7 w-7 shrink-0
                        items-center justify-center
                        rounded-lg
                        bg-[var(--background)]
                        text-xs font-black
                        text-[var(--panel-title)]
                        sm:h-8 sm:w-8 sm:text-sm
                      "
                    >
                      {index + 1}
                    </div>

                    {/* CLUB LOGO */}

                    <div
                      className="
                        flex h-9 w-9 shrink-0
                        items-center justify-center
                        sm:h-11 sm:w-11
                      "
                    >
                      {stage.logoUrl ? (
                        <img
                          src={stage.logoUrl}
                          alt=""
                          className="
                            h-full w-full object-contain
                          "
                          loading="lazy"
                          decoding="async"
                          draggable={false}
                        />
                      ) : (
                        <Shield
                          className="
                            h-6 w-6
                            text-[var(--panel-text)]
                            opacity-60
                          "
                          aria-hidden="true"
                        />
                      )}
                    </div>

                    {/* CLUB SELECTION */}

                    <button
                      type="button"
                      onClick={() => selectCard(stage.stageId, index)}
                      disabled={locked}
                      aria-pressed={selected}
                      aria-label={
                        `Posición ${index + 1}: ${clubName}. ` +
                        "Seleccionar para intercambiar"
                      }
                      className="
                        flex min-h-10 min-w-0 flex-1
                        items-center gap-2
                        rounded-md
                        text-left
                        text-xs font-bold leading-tight
                        text-[var(--panel-text)]
                        outline-none
                        disabled:cursor-not-allowed
                        sm:text-sm lg:text-base
                      "
                    >
                      <span className="min-w-0 flex-1 break-words">
                        {clubName}
                      </span>

                      {selected && (
                        <Check
                          className="
                            h-4 w-4 shrink-0
                            text-[var(--panel-button-bg)]
                          "
                          aria-hidden="true"
                        />
                      )}
                    </button>

                    {/* MOVE BUTTONS */}

                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() => move(index, index - 1)}
                        disabled={locked || index === 0}
                        aria-label={`Subir ${clubName}`}
                        className="
                          flex h-8 w-8 items-center
                          justify-center rounded-lg
                          border border-[var(--circle-border)]
                          text-[var(--panel-text)]
                          transition-all
                          hover:bg-[var(--background)]
                          active:scale-95
                          disabled:cursor-not-allowed
                          disabled:opacity-25
                          sm:h-9 sm:w-9
                        "
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => move(index, index + 1)}
                        disabled={locked || index === cards.length - 1}
                        aria-label={`Bajar ${clubName}`}
                        className="
                          flex h-8 w-8 items-center
                          justify-center rounded-lg
                          border border-[var(--circle-border)]
                          text-[var(--panel-text)]
                          transition-all
                          hover:bg-[var(--background)]
                          active:scale-95
                          disabled:cursor-not-allowed
                          disabled:opacity-25
                          sm:h-9 sm:w-9
                        "
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    {/* DRAG HANDLE */}

                    <GripVertical
                      className="
                        hidden h-4 w-4 shrink-0
                        text-[var(--panel-text)]
                        opacity-40 sm:block
                      "
                      aria-hidden="true"
                    />
                  </li>
                );
              })}
            </ol>
          </div>

          {/* BOARD FOOTER */}

          <div
            className="
              mt-2 shrink-0 text-center
              sm:mt-3
            "
          >
            <p
              className="
                text-[10px] leading-snug
                text-[var(--panel-text)]
                sm:text-xs
              "
            >
              Arrastrá, usá las flechas o seleccioná dos clubes para
              intercambiarlos.
            </p>
          </div>
        </div>
      </section>

      {/* =====================================================
          RIGHT PANEL — PLAYER AND CONTROLS
      ===================================================== */}

      <aside
        className="
          flex h-[40%] min-h-0 w-full
          items-center justify-center
          overflow-y-auto overflow-x-hidden
          bg-[var(--panel-bg)]
          px-3 py-3
          sm:px-6 sm:py-4
          lg:h-full lg:w-1/2 lg:p-8
        "
      >
        <div
          className="
            flex w-full max-w-md
            flex-col items-center
          "
        >
          {/* PLAYER */}

          <div
            className="
              mb-2 flex flex-col items-center
              sm:mb-4
            "
          >
            <div
              className="
                mb-2 flex h-14 w-14
                items-center justify-center
                overflow-hidden rounded-full
                border-2 border-[var(--circle-border)]
                bg-[var(--panel-card-bg)]
                shadow-md
                sm:h-20 sm:w-20
                lg:h-28 lg:w-28
              "
            >
              {player?.profileImage ? (
                <img
                  src={player.profileImage}
                  alt={playerName}
                  className="
                    h-full w-full object-cover
                  "
                  loading="eager"
                  decoding="async"
                />
              ) : (
                <UserRound
                  className="
                    h-7 w-7
                    text-[var(--panel-text)]
                    sm:h-10 sm:w-10
                  "
                  aria-hidden="true"
                />
              )}
            </div>

            <h3
              className="
                text-center text-lg font-black
                leading-tight tracking-tight
                text-[var(--panel-title)]
                sm:text-2xl lg:text-3xl
              "
            >
              {playerName}
            </h3>
          </div>

          {/* GAME MODE */}

          <div
            className="
              mb-2 flex justify-center
              sm:mb-4
            "
          >
            <GameModeIndicator
              mode={mode}
              lives={state.lives}
              startedAt={state.startedAt}
              timeLeft={state.timeLeft}
              onTimeEnd={handleTimeEnd}
            />
          </div>

          {/* DESCRIPTION */}

          <div className="mb-2 text-center sm:mb-4">
            <p
              className="
                text-xs text-[var(--panel-text)]
                sm:text-sm lg:text-base
              "
            >
              Ordená las {cards.length} etapas de su carrera.
            </p>

            <p
              className="
                mt-1 text-[10px]
                text-[var(--panel-text)]
                opacity-75 sm:text-xs
              "
            >
              Las fechas se revelan al finalizar.
            </p>
          </div>

          {/* ACTION CARD */}

          {!gameOver && (
            <div
              className="
                w-full space-y-2 rounded-xl
                bg-[var(--panel-card-bg)]
                p-3 shadow-lg
                sm:space-y-3 sm:p-4
              "
            >
              {checks > 0 && (
                <p
                  role="status"
                  className="
                    text-center text-xs
                    text-[var(--panel-text)]
                    sm:text-sm
                  "
                >
                  Intentos realizados: {checks}
                </p>
              )}

              {selectedId && (
                <p
                  className="
                    text-center text-xs
                    text-[var(--panel-text)]
                  "
                >
                  Seleccioná otro club para intercambiar posiciones.
                </p>
              )}

              <button
                type="button"
                onClick={handleSubmit}
                disabled={locked}
                className="
                  w-full rounded-lg
                  bg-[var(--panel-button-bg)]
                  px-4 py-2.5
                  text-sm font-bold
                  text-[var(--panel-button-text)]
                  transition-all
                  hover:opacity-90
                  active:scale-[0.98]
                  disabled:cursor-not-allowed
                  disabled:opacity-50
                  sm:py-3 sm:text-base
                "
              >
                Confirmar orden
              </button>
            </div>
          )}

          {/* GAME OVER */}

          {gameOver && (
            <div
              className="
                w-full rounded-xl
                bg-[var(--panel-card-bg)]
                p-4 text-center
                shadow-lg
              "
            >
              <p
                className="
                  text-base font-bold
                  text-[var(--panel-title)]
                  sm:text-xl
                "
              >
                Partida finalizada
              </p>

              <p
                className="
                  mt-1 text-xs
                  text-[var(--panel-text)]
                  sm:text-sm
                "
              >
                Consultá el resultado de tu trayectoria.
              </p>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
