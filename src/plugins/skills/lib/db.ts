import { muPathUnder, muStateDir } from "../../core/lib/utils/paths";
import { openSqlite, type Sqlite } from "../../core/lib/utils/sql";
import { SKILLS_DB_NAME } from "../constants";
import { SKILLS_MIGRATIONS } from "./schema";

export const skillsDbPath = (env: NodeJS.ProcessEnv = process.env): string =>
  muPathUnder(muStateDir(env), SKILLS_DB_NAME);

export const openSkillsDb = (path: string = skillsDbPath()): Sqlite =>
  openSqlite(path, SKILLS_MIGRATIONS);
