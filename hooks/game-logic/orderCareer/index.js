/**
 * Order Career: motor independiente y sin dependencias de navegador.
 * Recibe `content.stages` ya validado por hydrateOrderCareer del backend.
 * El frontend nunca utiliza las fechas para revelar la respuesta durante el juego.
 */

const getId = (value) => value == null ? null : String(value);
const sameVisibleOrder = (ids, stages) => {
  if (!Array.isArray(ids) || ids.length !== stages.length) return false;
  const byId = new Map(stages.map((stage) => [stage.stageId, stage.clubId]));
  if (byId.size !== stages.length || new Set(ids).size !== ids.length) return false;
  return ids.every((stageId, index) => byId.get(stageId) === stages[index].clubId);
};

function isValidStages(stages) {
  if (!Array.isArray(stages) || stages.length < 4 || stages.length > 7) return false;
  const ids = new Set();
  for (const step of stages) {
    if (!step || typeof step.stageId !== "string" || !step.stageId ||
        !getId(step.clubId) || !step.clubName ||
        !Number.isFinite(Date.parse(step.fromDate)) || ids.has(step.stageId)) return false;
    ids.add(step.stageId);
  }
  for (let i = 1; i < stages.length; i++) {
    if (Date.parse(stages[i - 1].fromDate) >= Date.parse(stages[i].fromDate)) return false;
  }
  return true;
}

function shuffleStages(stages, random = Math.random) {
  const input = stages.map((s) => s.stageId);
  const shuffled = [...input];
  // Fisher-Yates; puede producir orden correcto, por eso hay corrección abajo.
  for (let i = shuffled.length - 1; i > 0; i--) {
    const r = Number(random());
    const j = Number.isFinite(r) ? Math.min(i, Math.max(0, Math.floor(r * (i + 1)))) : 0;
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  if (sameVisibleOrder(shuffled, stages)) {
    // Hay al menos dos clubes distintos (el validador backend no admite adyacentes idénticos).
    const firstDifferent = stages.findIndex((s) => s.clubId !== stages[0].clubId);
    if (firstDifferent > 0) {
      [shuffled[0], shuffled[firstDifferent]] = [shuffled[firstDifferent], shuffled[0]];
    }
  }
  return shuffled;
}

function finish(state, win) {
  const nextState = {
    ...state,
    gameOver: true,
    gameWon: win,
    endedAt: Date.now(),
  };
  return { phase: "END", state: nextState, result: { win, gameData: nextState } };
}

export const orderCareerLogic = {
  setup({ content, mode }) {
    const stages = content?.stages;
    const player = content?.player;
    if (content?.type !== "order-career" || !player?._id || !isValidStages(stages)) {
      return { state: null, context: { error: "INVALID_ORDER_CAREER_CONTENT" } };
    }
    const isLives = mode?.type === "lives";
    const configured = Number(mode?.baseValue ?? 3);
    const lives = isLives ? (Number.isFinite(configured) && configured > 0 ? Math.floor(configured) : 3) : null;
    return {
      state: {
        player,
        stages,
        orderedStageIds: shuffleStages(stages),
        lives,
        gameMode: isLives ? "lives" : "normal",
        checks: 0,
        gameOver: false,
        gameWon: false,
        startedAt: Date.now(),
        endedAt: null,
      },
      context: {},
    };
  },

  resolver({ state, action }) {
    if (!state || !action || state.gameOver) return null;
    switch (action.type) {
      case "SWAP": {
        const { from, to } = action.payload ?? {};
        const n = state.orderedStageIds.length;
        if (!Number.isInteger(from) || !Number.isInteger(to) ||
            from < 0 || to < 0 || from >= n || to >= n || from === to) return null;
        const orderedStageIds = [...state.orderedStageIds];
        [orderedStageIds[from], orderedStageIds[to]] = [orderedStageIds[to], orderedStageIds[from]];
        return { state: { ...state, orderedStageIds } };
      }
      case "MOVE": {
        const { from, to } = action.payload ?? {};
        const n = state.orderedStageIds.length;
        if (!Number.isInteger(from) || !Number.isInteger(to) ||
            from < 0 || to < 0 || from >= n || to >= n || from === to) return null;
        const orderedStageIds = [...state.orderedStageIds];
        orderedStageIds.splice(to, 0, orderedStageIds.splice(from, 1)[0]);
        return { state: { ...state, orderedStageIds } };
      }
      case "SUBMIT": {
        const correct = sameVisibleOrder(state.orderedStageIds, state.stages);
        const attempts = state.checks + 1;
        const nextState = { ...state, checks: attempts };
        if (correct) return finish(nextState, true);
        if (state.gameMode !== "lives") return finish(nextState, false);
        const lives = Math.max(0, (state.lives ?? 0) - 1);
        if (lives === 0) return finish({ ...nextState, lives }, false);
        return { state: { ...nextState, lives } };
      }
      default:
        return null;
    }
  },
};

export { isValidStages, sameVisibleOrder, shuffleStages };
