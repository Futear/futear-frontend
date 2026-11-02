import { notFound } from "next/navigation";

import { getAllScopes } from "@/lib/getScopes";
import { resolveGameForScope, resolveGamesForScope } from "@/lib/resolveGames";
import { getAllGames } from "@/lib/getAllGames";

import GameContainer from "@/components/game-core/GameContainer";
import Navbar from "@/components/layout/Navbar";

export const dynamic = "force-dynamic";
export const dynamicParams = true;

const SITE_URL = "https://futear.app";

/* =========================================================
   STATIC PARAMS
========================================================= */

export function generateStaticParams() {
  const params = [];

  /*
   * =====================================================
   * FIXED / EVENT GAMES
   * =====================================================
   */

  for (const game of getAllGames()) {
    if (!game?.active || !game?.gameType) {
      continue;
    }

    params.push({
      gameSlug: game.gameType,
    });
  }

  /*
   * =====================================================
   * GLOBAL ROTATING POOL
   * =====================================================
   */

  const globalGames = resolveGamesForScope("global");

  const rotating = globalGames.find((game) => game.gameType === "__rotating__");

  const poolGames = rotating?.rotationConfig?.poolGames || [];

  for (const game of poolGames) {
    if (!game?.gameType) {
      continue;
    }

    params.push({
      gameSlug: game.gameType,
    });
  }

  /*
   * =====================================================
   * DEDUPLICATE
   * =====================================================
   */

  const unique = new Map();

  for (const param of params) {
    if (!unique.has(param.gameSlug)) {
      unique.set(param.gameSlug, param);
    }
  }

  return [...unique.values()];
}

/* =========================================================
   METADATA
========================================================= */

export async function generateMetadata({ params }) {
  const { gameSlug } = await params;

  const globalScope = getAllScopes().find(
    (scope) => scope.slug === "global" || scope.context === "global",
  );

  if (!globalScope) {
    return {};
  }

  /*
   * Resolver principal.
   *
   * Esto también encuentra juegos que pertenecen al
   * rotating pool aunque no sean los de hoy.
   */
  let game = resolveGameForScope("global", gameSlug);

  /*
   * Fallback para juegos fijos/eventos.
   */

  if (!game) {
    game = getAllGames().find((item) => item.gameType === gameSlug);
  }

  if (!game) {
    return {};
  }

  const gameTitle = game.presentation?.title || game.gameType || gameSlug;

  const description =
    game.presentation?.description || game.objective || "Juego de fútbol";

  return {
    title: `${gameTitle} | Futear`,

    description,

    alternates: {
      canonical: `${SITE_URL}/games/${gameSlug}`,
    },

    openGraph: {
      title: `${gameTitle} | Futear`,

      description,

      url: `${SITE_URL}/games/${gameSlug}`,

      siteName: "Futear",

      locale: "es_AR",

      type: "website",

      images: [
        {
          url: `${SITE_URL}${globalScope.branding?.logo}`,
          width: 1200,
          height: 1200,
          alt: gameTitle,
        },
      ],
    },

    twitter: {
      card: "summary_large_image",

      title: `${gameTitle} | Futear`,

      description,

      images: [`${SITE_URL}${globalScope.branding?.logo}`],
    },
  };
}

/* =========================================================
   PAGE
========================================================= */

export default async function GlobalGamePage({ params }) {
  const { gameSlug } = await params;

  const globalScope = getAllScopes().find(
    (scope) => scope.slug === "global" || scope.context === "global",
  );

  if (!globalScope) {
    notFound();
  }

  /*
   * =====================================================
   * RESOLVER
   * =====================================================
   *
   * No pregunta si el juego es el de hoy.
   *
   * Solo:
   *
   * - fixed → existe
   * - event → existe
   * - rotating pool → existe
   * - inexistente → null
   */

  const gameDefinition = resolveGameForScope("global", gameSlug);

  if (!gameDefinition?.active) {
    notFound();
  }

  /*
   * =====================================================
   * ALL GAMES
   * =====================================================
   */

  const allScopeGames = resolveGamesForScope("global");

  /*
   * =====================================================
   * GROUP KEY
   * =====================================================
   */

  const groupKey =
    gameDefinition.source === "rotating"
      ? gameDefinition.groupKey || "global-pool-rotating"
      : `global-${gameDefinition.source}-${gameSlug}`;

  /*
   * =====================================================
   * JSON-LD
   * =====================================================
   */

  const jsonLd = {
    "@context": "https://schema.org",

    "@type": "Game",

    name: gameDefinition.presentation?.title,

    description: gameDefinition.presentation?.description,

    genre: "Sports",

    url: `${SITE_URL}/games/${gameSlug}`,
  };

  return (
    <>
      <Navbar />

      <div className="h-screen pt-[56px] md:pt-[64px]">
        <GameContainer
          gameDefinition={gameDefinition}
          allScopeGames={allScopeGames}
          groupKey={groupKey}
          scope={globalScope}
          context="global"
          homeUrl="/"
        />

        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd),
          }}
        />
      </div>
    </>
  );
}
