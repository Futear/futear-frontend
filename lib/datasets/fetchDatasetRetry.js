// lib/datasets/fetchDatasetRetry.js
//
// Reintento controlado sobre fetchDataset.
//
// Contrato:
//   - resultado distinto de null (datos o []) -> exito, sin reintento
//   - result === null (error real) -> reintenta hasta `retries`
//     veces con `delayMs` entre intentos
//   - shouldContinue: cancelacion (desmontaje/cambio de scope) —
//     corta la espera y los reintentos, sin polling infinito
//
// Inyectable en tests: fetchDatasetFn y sleep son parametros.
import { fetchDataset } from "./fetchDataset";

export const DATASET_MAX_AUTO_RETRIES = 1;
export const DATASET_RETRY_DELAY_MS = 1500;

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchDatasetWithRetry({
  params,
  fetchDatasetFn = fetchDataset,
  retries = DATASET_MAX_AUTO_RETRIES,
  delayMs = DATASET_RETRY_DELAY_MS,
  sleep = defaultSleep,
  shouldContinue = () => true,
}) {
  let result = await fetchDatasetFn(params);

  let attempt = 0;

  while (result === null && attempt < retries && shouldContinue()) {
    attempt += 1;

    await sleep(delayMs);

    if (!shouldContinue()) {
      break;
    }

    result = await fetchDatasetFn(params);
  }

  return result;
}
