import {
  displayPath,
  muPathUnder,
  muStateDir,
} from "../../core/lib/utils/paths";
import { openSqlite, type Sqlite } from "../../core/lib/utils/sql";
import { GUARDRAILS_DB_NAME } from "../constants";
import { GUARDRAILS_MIGRATIONS } from "./schema";

export const guardrailsDbPath = (
  env: NodeJS.ProcessEnv = process.env,
): string => muPathUnder(muStateDir(env), GUARDRAILS_DB_NAME);

export const guardrailsDbDisplay = (
  env: NodeJS.ProcessEnv = process.env,
): string => displayPath(guardrailsDbPath(env), env);

export const openGuardrailsDb = (path: string = guardrailsDbPath()): Sqlite =>
  openSqlite(path, GUARDRAILS_MIGRATIONS);
