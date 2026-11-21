import { muPathUnder, muStateDir } from "../../core/lib/utils/paths";
import { openSqlite, type Sqlite } from "../../core/lib/utils/sql";
import { MEMORY_DB_NAME } from "../constants";
import { MEMORY_MIGRATIONS } from "./schema";

export const memoryDbPath = (env: NodeJS.ProcessEnv = process.env): string =>
  muPathUnder(muStateDir(env), MEMORY_DB_NAME);

export const openMemoryDb = (path: string = memoryDbPath()): Sqlite =>
  openSqlite(path, MEMORY_MIGRATIONS);
