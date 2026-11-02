import Link from "next/link";
import { Trophy, ArrowLeft } from "lucide-react";
import ExploreScopes from "./ExploreScopes";

export function HomeHeader({ scopes, scope, isGlobal }) {
  const title = isGlobal
    ? "Bienvenido a Futear"
    : `Bienvenido a ${scope?.name}`;

  return (
    <>
      <h1
        className="
          text-4xl
          font-bold
          text-center
          mt-12
          text-[var(--home-title-text)]

          max-sm:text-3xl
          max-sm:px-4
        "
      >
        {title}
      </h1>

      <div
        className="
          flex
          items-center
          justify-center

          gap-4

          my-6

          flex-wrap

          max-sm:gap-2
          max-sm:px-3
        "
      >
        {!isGlobal && (
          <Link
            href="/"
            prefetch={false}
            className="
              flex
              items-center
              gap-2

              px-5
              py-3

              rounded-lg

              bg-[var(--home-button-bg)]
              text-[var(--home-button-text)]

              transition-all

              max-sm:px-4
              max-sm:py-2.5
              max-sm:text-sm
            "
          >
            <ArrowLeft
              className="
                w-4
                h-4
                shrink-0
              "
            />
            Home
          </Link>
        )}

        <button
          disabled
          className="
            flex
            items-center
            gap-2

            px-5
            py-3

            rounded-lg

            bg-[var(--home-button-bg-2)]
            text-[var(--home-button-text-2)]

            opacity-50

            max-sm:px-4
            max-sm:py-2.5
            max-sm:text-sm
          "
        >
          <Trophy
            className="
              w-4
              h-4
              shrink-0
            "
          />
          Rankings
        </button>

        <ExploreScopes scopes={scopes} />
      </div>
    </>
  );
}
