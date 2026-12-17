import "server-only";
import { parseEnv, type AppEnv } from "./env.schema";

let cached: AppEnv | undefined;

/** Validated server environment. Import only from server code. */
export function getEnv(): AppEnv {
  cached ??= parseEnv(process.env);
  return cached;
}
