import fs from "fs";
import path from "path";
import { notFound } from "next/navigation";

import { getAllScopes, getScopeBySlug } from "@/lib/getScopes";
import { resolveGameForScope, resolveGamesForScope } from "@/lib/resolveGames";

import GameContainer from "@/components/game-core/GameContainer";

export const dynamic = "force-dynamic";
export const dynamicParams = true;

const SITE_URL = "https://futear.app";

/* =========================================================
   STATIC PARAMS
========================================================= */

export function generateStaticParams() {
  const params = [];

  const scopes = getAllScopes();

  for (const scope of scopes) {
    if (scope.slug === "global") {
      continue;
    }

    const games = resolveGamesForScope(scope.slug);

    /*
     * =====================================================
     * FIXED / EVENTS
     * =====================================================
     */

    for (const game of games) {
      if (game.source !== "rotating" && game.gameType !== "__rotating__") {
        params.push({
          slug: scope.slug,
          gameSlug: game.gameType,
        });
      }
    }

    /*
     * =====================================================
     * ROTATING POOL
     *
     * Importante:
     * incluimos TODOS los juegos del pool.
     *
     * No importa cuál sea el juego de hoy.
     * La URL debe existir para todos los juegos válidos
     * del pool.
     * =====================================================
     */

    const rotating = games.find((game) => game.gameType === "__rotating__");

    const poolGames = rotating?.rotationConfig?.poolGames || [];

    for (const game of poolGames) {
      if (!game?.gameType) {
        continue;
      }

      params.push({
        slug: scope.slug,
        gameSlug: game.gameType,
      });
    }
  }

  /*
   * =====================================================
   * DEDUPLICATE
   * =====================================================
   */

  const unique = new Map();

  for (const param of params) {
    const key = `${param.slug}/${param.gameSlug}`;

    if (!unique.has(key)) {
      unique.set(key, param);
    }
  }

  return [...unique.values()];
}

/* =========================================================
   METADATA
========================================================= */

export async function generateMetadata({ params }) {
  const { slug, gameSlug } = await params;

  const scope = getScopeBySlug(slug);

  if (!scope) {
    return {};
  }

  /*
   * Resolvemos el juego concreto.
   *
   * Para un juego rotativo esto funciona aunque NO sea
   * el juego de hoy, porque resolveGameForScope ahora
   * valida pertenencia al pool y no disponibilidad diaria.
   */
  let gameDefinition = resolveGameForScope(slug, gameSlug);

  /*
   * Fallback defensivo.
   *
   * Esto permite generar metadata incluso si la definición
   * existe físicamente pero por alguna razón no pudo ser
   * resuelta por el scheduler.
   */
  if (!gameDefinition) {
    const gamePath = path.join(
      process.cwd(),
      "config/games",
      `${gameSlug}.json`,
    );

    if (!fs.existsSync(gamePath)) {
      return {};
    }

    try {
      gameDefinition = JSON.parse(fs.readFileSync(gamePath, "utf-8"));
    } catch {
      return {};
    }
  }

  const gameTitle =
    gameDefinition.presentation?.title || gameDefinition.gameType || gameSlug;

  const description =
    gameDefinition.presentation?.description ||
    gameDefinition.objective ||
    `Juego de ${scope.name}`;

  return {
    title: `${gameTitle} | ${scope.name}`,

    description,

    alternates: {
      canonical: `${SITE_URL}/${scope.slug}/${gameSlug}`,
    },

    openGraph: {
      title: `${gameTitle} | ${scope.name}`,

      description,

      url: `${SITE_URL}/${scope.slug}/${gameSlug}`,

      siteName: "Futear",

      locale: "es_AR",

      type: "website",

      images: [
        {
          url: `${SITE_URL}${scope.branding?.logo}`,
          width: 1200,
          height: 1200,
          alt: gameTitle,
        },
      ],
    },

    twitter: {
      card: "summary_large_image",

      title: `${gameTitle} | ${scope.name}`,

      description,

      images: [`${SITE_URL}${scope.branding?.logo}`],
    },
  };
}

/* =========================================================
   PAGE
========================================================= */

export default async function GamePage({ params }) {
  const { slug, gameSlug } = await params;

  const scope = getScopeBySlug(slug);

  if (!scope) {
    notFound();
  }

  /*
   * =====================================================
   * FUENTE DE VERDAD PARA LA URL
   * =====================================================
   *
   * IMPORTANTE:
   *
   * resolveGameForScope() NO determina si es el juego
   * de hoy.
   *
   * Solamente determina si este juego existe y pertenece
   * al scope.
   *
   * Por lo tanto:
   *
   * /futcuervo/career
   *
   * puede devolver 200 aunque hoy toque connections.
   */

  const gameDefinition = resolveGameForScope(slug, gameSlug);

  /*
   * Si el juego no existe en el scope/pool:
   *
   * 404.
   */

  if (!gameDefinition?.active) {
    notFound();
  }

  /*
   * =====================================================
   * TODOS LOS JUEGOS DEL SCOPE
   * =====================================================
   */

  const allScopeGames = resolveGamesForScope(slug);

  /*
   * =====================================================
   * GROUP KEY
   * =====================================================
   */

  const groupKey =
    gameDefinition.source === "rotating"
      ? gameDefinition.groupKey ||
        `${slug}-pool-${gameDefinition.rotationConfig?.poolSlug || "rotating"}`
      : `${slug}-${gameDefinition.source}-${gameSlug}`;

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

    url: `${SITE_URL}/${scope.slug}/${gameSlug}`,
  };

  return (
    <div className="h-screen pt-[56px] md:pt-[64px]">
      <GameContainer
        gameDefinition={gameDefinition}
        allScopeGames={allScopeGames}
        groupKey={groupKey}
        scope={scope}
        context={scope.context}
        homeUrl={`/${slug}`}
      />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd),
        }}
      />
    </div>
  );
}
