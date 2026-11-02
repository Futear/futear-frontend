"use client";

/* =========================================================
   HELPERS
========================================================= */

function getId(value) {
  return (
    value?._id ||
    value?.id ||
    value?.entityId ||
    value?.entity?._id ||
    value?.entity?.id ||
    null
  );
}

function getName(value) {
  if (!value) return "";

  if (typeof value === "string") {
    return value;
  }

  return (
    value?.shortName ||
    value?.name ||
    value?.fullName ||
    value?.title ||
    value?.entity?.shortName ||
    value?.entity?.name ||
    value?.player?.shortName ||
    value?.player?.name ||
    ""
  );
}

function getImage(value) {
  if (!value || typeof value === "string") {
    return null;
  }

  return (
    value?.entity?.image ||
    value?.image ||
    value?.logoUrl ||
    value?.logo ||
    value?.profileImage ||
    value?.flagImage ||
    value?.entity?.logoUrl ||
    value?.entity?.flagImage ||
    null
  );
}

/* =========================================================
   TEAM DISPLAY
========================================================= */

function TeamDisplay({ team, name, hidden, hiddenLabel }) {
  const image = getImage(team);

  return (
    <div
      className="
        min-w-0
        flex-1
        flex
        flex-col
        items-center
        justify-center
        gap-1.5
      "
    >
      <div
        className="
          flex
          h-14
          w-14
          items-center
          justify-center
          overflow-hidden
          rounded-full
          bg-[var(--white)]
          shadow-sm
          sm:h-20
          sm:w-20
          border
          border-[color:color-mix(in_srgb,var(--panel-card-text)_15%,transparent)]
        "
      >
        {!hidden && image ? (
          <img
            src={image}
            alt={name}
            className="
              h-full
              w-full
              object-contain
              p-2
            "
          />
        ) : (
          <span
            className="
              text-xs
              font-black
              text-[var(--panel-card-text)]
              sm:text-sm
            "
          >
            {hidden ? hiddenLabel : name.slice(0, 2).toUpperCase()}
          </span>
        )}
      </div>

      <div
        className="
          max-w-full
          truncate
          text-center
          text-xs
          font-black
          text-[var(--panel-card-text)]
          sm:text-sm
        "
      >
        {hidden ? hiddenLabel : name}
      </div>
    </div>
  );
}

/* =========================================================
   GOAL
========================================================= */

function GoalItem({ goal, score, hidden }) {
  const playerName = hidden ? "Jugador" : getName(goal?.player) || "Jugador";

  const minute =
    goal?.minute !== undefined &&
    goal?.minute !== null &&
    String(goal.minute).trim() !== ""
      ? `${goal.minute}'`
      : "—";

  return (
    <div className="flex min-h-6 min-w-0 items-center gap-1.5">
      {/* =================================================
          MINUTE
      ================================================= */}

      <div
        className="
          min-w-8
          shrink-0
          rounded-md
          bg-[var(--panel-card-divider)]
          px-1
          py-1
          text-center
          text-[9px]
          font-black
          text-[var(--panel-card-text)]
        "
      >
        {minute}
      </div>

      {/* =================================================
          PLAYER
      ================================================= */}

      <div className="min-w-0 flex-1">
        <div
          className="
            truncate
            text-[10px]
            font-bold
            leading-3
            text-[var(--panel-card-text)]
            sm:text-xs
            sm:leading-4
          "
        >
          {playerName}
        </div>

        {goal?.penalty && (
          <div
            className="
              text-[7px]
              font-black
              uppercase
              leading-2
              tracking-wide
              text-[var(--panel-card-text)]
              opacity-75
            "
          >
            Penal
          </div>
        )}
      </div>

      {/* =================================================
          SCORE
      ================================================= */}

      <div
        className="
          shrink-0
          rounded-md
          border
          border-[color:color-mix(in_srgb,var(--panel-card-text)_15%,transparent)]
          bg-[var(--panel-card-divider)]
          px-1.5
          py-1
          text-[9px]
          font-black
          text-[var(--panel-card-text)]
        "
      >
        {score.home}-{score.away}
      </div>
    </div>
  );
}

/* =========================================================
   BUILD CHRONOLOGICAL GOALS
========================================================= */

function buildGoalEvents(goals) {
  let homeScore = 0;
  let awayScore = 0;

  return goals
    .map((goal, index) => ({
      goal,
      originalIndex: index,
    }))
    .sort((a, b) => {
      const minuteA = Number(a.goal?.minute || 0);
      const minuteB = Number(b.goal?.minute || 0);

      return minuteA - minuteB || a.originalIndex - b.originalIndex;
    })
    .map(({ goal, originalIndex }) => {
      if (goal?.team === "home") {
        homeScore += 1;
      }

      if (goal?.team === "away") {
        awayScore += 1;
      }

      return {
        goal,
        originalIndex,
        score: {
          home: homeScore,
          away: awayScore,
        },
      };
    });
}

/* =========================================================
   GOAL COLUMN
========================================================= */

function GoalsColumn({ events, team, hiddenScorers }) {
  const filteredEvents = events.filter((event) => event.goal?.team === team);

  return (
    <div className="h-[90px] min-w-0 flex-1">
      {filteredEvents.length === 0 ? (
        <div
          className="
            flex
            h-full
            items-center
            justify-center
            rounded-xl
            bg-[var(--panel-card-divider)]
            px-3
            text-center
            text-[10px]
            font-semibold
            text-[var(--panel-card-text)]
          "
        >
          Sin goles
        </div>
      ) : (
        <div
          className="
            h-full
            overflow-y-auto
            overscroll-contain
            pr-1
            autocomplete-scroll
          "
        >
          <div className="space-y-1.5">
            {filteredEvents.map((event, index) => (
              <GoalItem
                key={`${event.goal?.minute}-${getId(
                  event.goal?.player,
                )}-${index}`}
                goal={event.goal}
                score={event.score}
                hidden={hiddenScorers}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* =========================================================
   COMPETITION HEADER
========================================================= */

function CompetitionHeader({ competition, visible }) {
  const image = getImage(competition);
  const name = getName(competition);

  return (
    <div
      className="
        flex
        h-[64px]
        flex-col
        items-center
        justify-start
      "
    >
      {/* =================================================
          COMPETITION LOGO

          El círculo SIEMPRE está presente.

          Oculta:
          → mismo fondo
          → mismo círculo
          → ?

          Revelada:
          → mismo fondo
          → mismo círculo
          → logo

          De esta forma revelar la competición no cambia
          absolutamente nada del layout.
      ================================================= */}

      <div
        className="
          mb-1
          flex
          h-12
          w-12
          shrink-0
          items-center
          justify-center
          overflow-hidden
          rounded-full
          bg-[var(--white)]
          shadow-sm
          border
          border-[color:color-mix(in_srgb,var(--panel-card-text)_15%,transparent)]
        "
      >
        {visible && image ? (
          <img
            src={image}
            alt={name || "Competición"}
            className="
              h-full
              w-full
              object-contain
              p-0.5
            "
          />
        ) : (
          <span
            className="
              text-xs
              font-black
              text-[var(--panel-card-text)]
              sm:text-sm
            "
          >
            ?
          </span>
        )}
      </div>

      {/* =================================================
          COMPETITION NAME

          También ocupa siempre el mismo espacio.
      ================================================= */}

      <div
        className="
          h-4
          text-xs
          font-black
          leading-4
          text-[var(--panel-card-title)]
          sm:text-sm
        "
      >
        {visible ? name || "Competición" : "?"}
      </div>
    </div>
  );
}

/* =========================================================
   MAIN
========================================================= */

export default function MatchCard({
  match,
  scope,
  scopeSide,
  correctFields = {},
  revealAll = false,
}) {
  if (!match) {
    return null;
  }

  const isScopedMatch = scope === "club" || scope === "nationalTeam";

  /* =======================================================
     TEAM VISIBILITY
  ======================================================= */

  const homeKnown =
    revealAll ||
    (isScopedMatch
      ? scopeSide === "home" || Boolean(correctFields.opponent)
      : Boolean(correctFields.homeTeam));

  const awayKnown =
    revealAll ||
    (isScopedMatch
      ? scopeSide === "away" || Boolean(correctFields.opponent)
      : Boolean(correctFields.awayTeam));

  const homeHidden = !homeKnown;
  const awayHidden = !awayKnown;

  const homeName = getName(match.homeTeam);
  const awayName = getName(match.awayTeam);

  /* =======================================================
     SCORERS
  ======================================================= */

  const hideHomeScorers =
    !revealAll &&
    isScopedMatch &&
    scopeSide === "home" &&
    !correctFields.scopeScorers;

  const hideAwayScorers =
    !revealAll &&
    isScopedMatch &&
    scopeSide === "away" &&
    !correctFields.scopeScorers;

  /* =======================================================
     OTHER DATA
  ======================================================= */

  const competitionVisible =
    revealAll || scope === "competition" || Boolean(correctFields.competition);

  const stageVisible = revealAll || Boolean(correctFields.stage);

  const yearVisible = revealAll || Boolean(correctFields.year);

  /* =======================================================
     GOALS
  ======================================================= */

  const rawGoals = Array.isArray(match.goals) ? match.goals : [];

  const events = buildGoalEvents(rawGoals);

  /* =======================================================
     RENDER
  ======================================================= */

  return (
    <div
      className="
        w-full
        rounded-3xl
        border
        border-[color:color-mix(in_srgb,var(--panel-card-text)_12%,transparent)]
        bg-[var(--panel-card-bg)]
        p-3
        shadow-lg
        sm:p-5
      "
    >
      {/* =================================================
          HEADER
      ================================================= */}

      <div className="text-center">
        <CompetitionHeader
          competition={match.competition}
          visible={competitionVisible}
        />

        {/* =================================================
            STAGE + YEAR

            La fila siempre existe aunque ambos estén
            ocultos para evitar cualquier movimiento.
        ================================================= */}

        <div
          className="
            mt-2
            flex
            h-4
            items-center
            justify-center
            gap-2
            text-[10px]
            font-semibold
            text-[var(--panel-card-text)]
            sm:text-xs
          "
        >
          <span className={stageVisible ? "" : "invisible"}>
            {match.stage || "—"}
          </span>

          <span className={stageVisible && yearVisible ? "" : "invisible"}>
            •
          </span>

          <span className={yearVisible ? "" : "invisible"}>
            {String(match.date || "").slice(0, 4) || "—"}
          </span>
        </div>
      </div>

      {/* =================================================
          SCORE + TEAMS
      ================================================= */}

      <div
        className="
          mt-3
          flex
          items-center
          justify-center
          gap-2
          sm:mt-4
          sm:gap-6
        "
      >
        <TeamDisplay
          team={match.homeTeam}
          name={homeName}
          hidden={homeHidden}
          hiddenLabel="?"
        />

        <div
          className="
            flex
            shrink-0
            flex-col
            items-center
            justify-center
          "
        >
          <div
            className="
              text-3xl
              font-black
              tracking-tight
              text-[var(--panel-card-title)]
              sm:text-5xl
            "
          >
            {match.score?.home ?? 0}
            {" - "}
            {match.score?.away ?? 0}
          </div>

          {match.result?.method === "penalties" && (
            <div
              className="
                mt-1
                text-[9px]
                font-bold
                text-[var(--panel-card-text)]
                sm:text-[10px]
              "
            >
              Penales {match.result?.penalties?.home ?? 0}
              {" - "}
              {match.result?.penalties?.away ?? 0}
            </div>
          )}
        </div>

        <TeamDisplay
          team={match.awayTeam}
          name={awayName}
          hidden={awayHidden}
          hiddenLabel="?"
        />
      </div>

      {/* =================================================
          GOALS
      ================================================= */}

      <div
        className="
          mt-3
          rounded-2xl
          border
          border-[color:color-mix(in_srgb,var(--panel-card-text)_12%,transparent)]
          bg-[var(--panel-bg)]
          p-3
        "
      >
        {events.length === 0 ? (
          <div
            className="
              flex
              h-[84px]
              items-center
              justify-center
              text-center
              text-xs
              font-semibold
              text-[var(--panel-text)]
            "
          >
            No hubo goles.
          </div>
        ) : (
          <div className="flex gap-3">
            <GoalsColumn
              events={events}
              team="home"
              hiddenScorers={hideHomeScorers}
            />

            <div
              className="
                w-px
                shrink-0
                bg-[var(--panel-card-divider)]
              "
            />

            <GoalsColumn
              events={events}
              team="away"
              hiddenScorers={hideAwayScorers}
            />
          </div>
        )}
      </div>
    </div>
  );
}
