import { holdSourceTree } from "./filetree";
import { PROJECT_TREE } from "./projecttree";

/**
 * The staged project, standing in for this folder before anything reads it.
 *
 * A screen that lists files, ranks definitions or previews a file reaches the
 * project through `node:fs`, so the staged tree has to answer before the app's
 * own modules are loaded: this file is imported first by the screens test, and
 * the tree it stages is the one every panel in those pictures reads.
 */
holdSourceTree(PROJECT_TREE, process.cwd());
