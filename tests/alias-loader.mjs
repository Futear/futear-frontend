/**
 * Loader para node --test del frontend:
 *  - resuelve el alias "@/..." del proyecto Next.js,
 *  - completa extensiones (regla CJS-style) para imports
 *    relativos sin extension ("./currentDate"),
 *  - redirige "react" a tests/react-stub.mjs (los modulos de
 *    lib usan `cache()` de React 19 canary, que Node 20 no
 *    provee; en tests la memoizacion es la identidad).
 *
 * Alternativa a instalar dependencias (ts-node/vitest/webpack).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const testsDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(testsDir, "..");

const REACT_STUB_URL = pathToFileURL(
  path.join(testsDir, "react-stub.mjs"),
).href;

function pickExistingFile(absBase) {
  const candidates = [
    absBase,
    `${absBase}.js`,
    `${absBase}.mjs`,
    `${absBase}.jsx`,
    path.join(absBase, "index.js"),
    path.join(absBase, "index.mjs"),
  ];

  for (const file of candidates) {
    try {
      if (fs.statSync(file).isFile()) {
        return file;
      }
    } catch {
      /* next candidate */
    }
  }

  return null;
}

export async function resolve(specifier, context, nextResolve) {
  try {
    /* Stub de react para tests: solo `cache`, sin efectos. */
    if (specifier === "react") {
      return { url: REACT_STUB_URL, shortCircuit: true };
    }

    if (specifier.startsWith("@/")) {
      const filePath = pickExistingFile(
        path.join(repoRoot, specifier.slice(2)),
      );

      if (filePath) {
        return { url: pathToFileURL(filePath).href, shortCircuit: true };
      }
    }

    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      context.parentURL
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));

      const filePath = pickExistingFile(path.resolve(parentDir, specifier));

      if (filePath) {
        return { url: pathToFileURL(filePath).href, shortCircuit: true };
      }
    }
  } catch {
    /* fall through to default resolution */
  }

  return nextResolve(specifier, context);
}
