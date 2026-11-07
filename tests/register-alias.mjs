import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { fileURLToPath } from "node:url";

const testsDir = path.dirname(fileURLToPath(import.meta.url));

register(
  "./alias-loader.mjs",
  pathToFileURL(path.join(testsDir, "alias-loader.mjs")),
);
