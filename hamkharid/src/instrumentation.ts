import { parseEnv } from "./lib/env.schema";

/** Runs once when the server starts: fail fast on unsafe configuration. */
export function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    parseEnv(process.env);
  }
}
