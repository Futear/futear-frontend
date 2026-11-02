function getValidImageUrl(value) {
  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Devuelve exclusivamente una actionImage.
 * Nunca utiliza profileImage ni otras imágenes de perfil.
 */
export function getPlayerActionImage(player) {
  if (!player || typeof player !== "object") return null;

  const directImage = getValidImageUrl(player.actionImage);
  if (directImage) return directImage;

  const stats = player.stats;

  if (stats && typeof stats === "object" && !Array.isArray(stats)) {
    const statsImage = getValidImageUrl(stats.actionImage);
    if (statsImage) return statsImage;
  }

  if (Array.isArray(stats)) {
    for (const item of stats) {
      const image = getValidImageUrl(item?.actionImage);
      if (image) return image;
    }
  }

  const clubStats = player.clubStats;

  if (Array.isArray(clubStats)) {
    for (const item of clubStats) {
      const image = getValidImageUrl(item?.actionImage);
      if (image) return image;
    }
  } else if (clubStats && typeof clubStats === "object") {
    for (const item of Object.values(clubStats)) {
      const image = getValidImageUrl(item?.actionImage);
      if (image) return image;
    }
  }

  if (Array.isArray(player.clubsStats)) {
    for (const item of player.clubsStats) {
      const image = getValidImageUrl(item?.actionImage);
      if (image) return image;
    }
  }

  return null;
}

export function getPlayerStatValue(player, statKey) {
  if (!player) return 0;

  const getValue = (obj, key) => {
    if (!obj) return 0;

    if (key === "goals") {
      return obj.goals ?? obj.goal ?? obj.scoredGoals ?? 0;
    }

    if (key === "appearances") {
      return (
        obj.appearances ??
        obj.matches ??
        obj.apps ??
        obj.games ??
        obj.played ??
        obj.partidos ??
        obj.caps ??
        0
      );
    }

    return obj[key] ?? 0;
  };

  if (
    player.stats &&
    typeof player.stats === "object" &&
    !Array.isArray(player.stats)
  ) {
    return getValue(player.stats, statKey);
  }

  if (Array.isArray(player.stats)) {
    return player.stats.reduce((acc, stat) => {
      return acc + getValue(stat, statKey);
    }, 0);
  }

  if (Array.isArray(player.clubsStats)) {
    return player.clubsStats.reduce((acc, stat) => {
      return acc + getValue(stat, statKey);
    }, 0);
  }

  return getValue(player, statKey);
}

export function getRandomPlayer(
  players = [],
  excludeIds = [],
  statKey = "goals",
  recentPlayerIds = [],
) {
  const excludedIds = new Set(excludeIds.filter(Boolean).map(String));

  // Filtro obligatorio: ID válido e imagen de acción.
  // No se permite recurrir a profileImage.
  const filtered = players.filter((player) => {
    return (
      player?._id &&
      !excludedIds.has(String(player._id)) &&
      !!getPlayerActionImage(player)
    );
  });

  if (!filtered.length) {
    return null;
  }

  if (statKey !== "goals") {
    return filtered[Math.floor(Math.random() * filtered.length)];
  }

  const weighted = filtered.map((player) => {
    const goals = Number(getPlayerStatValue(player, "goals"));

    let weight = 1;

    if (goals === 0) {
      weight = 0.08;
    } else if (goals < 5) {
      weight = 0.25;
    } else if (goals < 15) {
      weight = 0.6;
    } else if (goals < 40) {
      weight = 1;
    } else if (goals < 80) {
      weight = 1.3;
    } else {
      weight = 1.6;
    }

    const recentIndex = recentPlayerIds.findIndex(
      (id) => String(id) === String(player._id),
    );

    if (recentIndex !== -1) {
      const recencyPenalty = recentPlayerIds.length - recentIndex;
      weight *= Math.max(0.08, 1 / (recencyPenalty * 2));
    }

    return {
      player,
      weight,
    };
  });

  const totalWeight = weighted.reduce((acc, item) => {
    return acc + item.weight;
  }, 0);

  let random = Math.random() * totalWeight;

  for (const item of weighted) {
    random -= item.weight;

    if (random <= 0) {
      return item.player;
    }
  }

  return weighted[0]?.player || null;
}

export function buildEndResult({ state, win }) {
  return {
    win,
    errors: state.errors || 0,
    gameData: {
      ...state,
    },
  };
}
