import { languageOfPath } from "../../core/lib/languages/source";
import {
  walkProject,
  type WalkedFiles,
} from "../../core/lib/files/projectWalk";
import { EDIT_LANGUAGES, MAX_PROJECT_FILES } from "../constants";

// A file this plugin can rewrite: a language its grammar speaks.
const rewritableFile = (name: string): boolean => {
  if (name.startsWith(".")) return false;
  const language = languageOfPath(name);
  return language !== null && EDIT_LANGUAGES.includes(language);
};

export const sourceFiles = (root: string): WalkedFiles =>
  walkProject(root, MAX_PROJECT_FILES, rewritableFile);

// Every file the project holds, in any language: a moved file may be named by
// one the plugin cannot rewrite, and the read still has to say where it sits.
export const everyFile = (
  root: string,
  limit = MAX_PROJECT_FILES,
): WalkedFiles => walkProject(root, limit);
