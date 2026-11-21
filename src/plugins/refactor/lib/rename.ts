import { countNoteOf } from "../../core/lib/utils/counts";
import { EDIT_LANGUAGES, MAX_REWRITE_FILES } from "../constants";
import { planOf, type FilePlan } from "./apply";
import { edit } from "./edits";
import {
  importsOf,
  isRelative,
  resolveModule,
  type ImportEntry,
} from "./imports";
import { collectFrom, SKIP_WORDS, type SourceFile } from "./parse";
import {
  declarationsOf,
  memberDeclarationsOf,
  nameSites,
  type Declaration,
  type NameSite,
  type SiteRole,
} from "./sites";
import { spellersOf } from "./spellers";
import { askedFileOf, inScope } from "./scope";
import type { RefactorNoteRow, RefactorSkippedRow } from "../types";

export interface RenameAsking {
  name: string;
  to: string;
  file: string;
  at: number;
  members: boolean;
  scope: string;
}

export interface Chosen {
  file: string;
  at: number;
  kind: string;

  exported: boolean;
  nested: boolean;
  member: boolean;
  alias: boolean;

  scopeStart: number;
  scopeEnd: number;
}

export interface RenamePlan {
  error: string;

  name: string;
  to: string;

  chosen: Chosen | null;
  members: boolean;
  scopeNote: string;

  plans: FilePlan[];
  notes: RefactorNoteRow[];
  skipped: RefactorSkippedRow[];

  scanned: number;
  truncated: boolean;
}

interface Spelling {
  file: SourceFile;
  sites: NameSite[];
  declarations: Declaration[];
  memberSites: NameSite[];
  imports: ImportEntry[];
}

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/u;

// A word the language already spends cannot be written into a file as a name.
const RESERVED: readonly string[] = [
  "as",
  "async",
  "await",
  "break",
  "case",
  "catch",
  "class",
  "const",
  "continue",
  "debugger",
  "default",
  "delete",
  "do",
  "else",
  "enum",
  "export",
  "extends",
  "false",
  "finally",
  "for",
  "function",
  "if",
  "import",
  "in",
  "instanceof",
  "interface",
  "let",
  "new",
  "null",
  "of",
  "return",
  "static",
  "super",
  "switch",
  "this",
  "throw",
  "true",
  "try",
  "typeof",
  "var",
  "void",
  "while",
  "with",
  "yield",
];

const blank = (name: string, to: string): RenamePlan => ({
  error: "",
  name,
  to,
  chosen: null,
  members: false,
  scopeNote: "",
  plans: [],
  notes: [],
  skipped: [],
  scanned: 0,
  truncated: false,
});

const refused = (
  plan: RenamePlan,
  error: string,
  notes: RefactorNoteRow[] = [],
): RenamePlan => ({
  ...plan,
  error,
  notes: notes.length === 0 ? plan.notes : notes,
});

export async function planRename(
  root: string,
  asking: RenameAsking,
): Promise<RenamePlan> {
  const name = asking.name.trim();
  const to = asking.to.trim();
  const plan = blank(name, to);

  if (to === "") return refused(plan, "no new name was given");
  if (to === name)
    return refused(
      plan,
      "`to` names the same spelling as `name`, so nothing would change",
    );
  if (RESERVED.includes(to))
    return refused(
      plan,
      `\`${to}\` is a word the language already spends, so it cannot be the new name`,
    );
  if (!IDENTIFIER.test(to))
    return refused(
      plan,
      `\`${to}\` is not a name this rewrite can write: a rewritten name is a plain identifier, with no space, no punctuation, and no digit at the front`,
    );

  const read = await readSpellings(root, name, asking.scope);
  plan.scanned = read.scanned;
  plan.truncated = read.truncated || read.files.length >= MAX_REWRITE_FILES;
  plan.skipped = read.skipped;

  if (read.spellings.length === 0)
    return refused(
      plan,
      `nothing in the files this read opens spells \`${name}\` as a name. A comment, a string, and a language the plugin does not rewrite are all outside this read.`,
    );

  const chosen = choose(read.spellings, asking, plan);
  if (chosen.chosen === null) return chosen;

  const withChoice = { ...plan, chosen: chosen.chosen };
  withChoice.members = asking.members || chosen.chosen.member;

  const declarers = new Set(
    read.spellings
      .filter((one) => one.declarations.length > 0)
      .map((one) => one.file.path),
  );

  return write(withChoice, chosen.chosen, asking, read.spellings, declarers);
}

async function readSpellings(
  root: string,
  name: string,
  scope: string,
): Promise<{
  spellings: Spelling[];
  files: SourceFile[];
  skipped: RefactorSkippedRow[];
  scanned: number;
  truncated: boolean;
}> {
  const listed = await spellersOf(root, name, scope);
  const spellings: Spelling[] = [];

  for (const file of listed.files) {
    const found = await collectFrom(file, (node) => ({
      sites: nameSites(node, name),
      declarations: declarationsOf(node, name),
      memberSites: memberDeclarationsOf(node, name),
      imports: importsOf(node),
    }));

    if (!found.ok) {
      listed.skipped.push({ file: file.path, why: SKIP_WORDS[found.reason] });
      continue;
    }

    spellings.push({
      file,
      sites: found.value.sites,
      declarations: found.value.declarations,
      memberSites: found.value.memberSites,
      imports: found.value.imports,
    });
  }

  return {
    spellings,
    files: listed.files,
    skipped: listed.skipped,
    scanned: listed.scanned,
    truncated: listed.truncated,
  };
}

type Choice = RenamePlan & { chosen: Chosen | null };

// A definition settled on from one spelling of the name. A member and an import
// alias carry no scope of their own, and neither is exported or nested.
const chosenFromSite = (
  hit: { path: string; site: NameSite },
  role: "member" | "alias",
): Chosen => ({
  file: hit.path,
  at: hit.site.line,
  kind: role === "member" ? "member" : "import alias",
  exported: false,
  nested: false,
  member: role === "member",
  alias: role === "alias",
  scopeStart: 0,
  scopeEnd: 0,
});

function choose(
  spellings: Spelling[],
  asking: RenameAsking,
  plan: RenamePlan,
): Choice {
  const named = askedFileOf(
    spellings.map((one) => one.file.path),
    asking.file,
  );

  if (named.error !== "")
    return { ...refused(plan, named.error), chosen: null };

  const inNamed = (path: string): boolean =>
    named.file === "" || path === named.file;
  const atAsked = (at: number): boolean => asking.at <= 0 || at === asking.at;

  // The spellings this call may settle on: every site of the asked kind, tagged
  // with the file it stands in, kept when it sits in the file and at the line
  // the call named.
  const hitsOf = (sites: (one: Spelling) => readonly NameSite[]) =>
    spellings
      .flatMap((one) =>
        sites(one).map((site) => ({ path: one.file.path, site })),
      )
      .filter((hit) => inNamed(hit.path) && atAsked(hit.site.line));

  const declared = spellings
    .flatMap((one) =>
      one.declarations.map((symbol) => ({
        path: one.file.path,
        one: { ...one, symbol },
      })),
    )
    .filter((hit) => inNamed(hit.path) && atAsked(hit.one.symbol.line));

  if (declared.length === 1) {
    const hit = declared[0] as {
      path: string;
      one: Spelling & { symbol: Declaration };
    };
    return {
      ...plan,
      chosen: {
        file: hit.path,
        at: hit.one.symbol.line,
        kind: hit.one.symbol.kind,
        exported: hit.one.symbol.exported,
        nested: hit.one.symbol.nested,
        member: false,
        alias: false,
        scopeStart: hit.one.symbol.scopeStart,
        scopeEnd: hit.one.symbol.scopeEnd,
      },
    };
  }

  if (declared.length > 1)
    return {
      ...refused(
        plan,
        `\`${asking.name}\` is declared ${String(declared.length)} times in what this read opens. Name the file it lives in, or the line its definition stands at, so the rewrite knows which one you mean.`,
        declared.slice(0, 8).map((hit) => ({
          file: hit.path,
          at: hit.one.symbol.line,
          why: `${hit.one.symbol.kind}${hit.one.symbol.exported ? ", exported" : ""}`,
        })),
      ),
      chosen: null,
    };

  const memberSites = hitsOf((one) => one.memberSites);

  if (memberSites.length > 0)
    return {
      ...plan,
      chosen: chosenFromSite(
        memberSites[0] as { path: string; site: NameSite },
        "member",
      ),
    };

  const aliases = hitsOf((one) =>
    one.sites.filter((site) => site.role === "alias"),
  );

  if (aliases.length > 0)
    return {
      ...plan,
      chosen: chosenFromSite(
        aliases[0] as { path: string; site: NameSite },
        "alias",
      ),
    };

  const spellings_ = spellings.reduce(
    (total, one) => total + one.sites.length,
    0,
  );

  return {
    ...refused(
      plan,
      `no definition of \`${asking.name}\` stands in the files this read opens, though the word is spelled there ${String(spellings_)} times. That is what a member name, an import alias, or a name this read cannot follow looks like: name the file and line to rewrite one of them.`,
      spellings.slice(0, 8).map((one) => ({
        file: one.file.path,
        at: one.sites[0]?.line ?? 0,
        why: `${String(one.sites.length)} spellings: ${roleNote(one.sites)}`,
      })),
    ),
    chosen: null,
  };
}

// A name a file keeps to itself reaches no further than that file, and a name
// defined inside another definition reaches no further than that one.
const reachesProject = (chosen: Chosen): boolean =>
  chosen.member || (chosen.exported && !chosen.nested && !chosen.alias);

function write(
  plan: RenamePlan,
  chosen: Chosen,
  asking: RenameAsking,
  spellings: Spelling[],
  declarers: ReadonlySet<string>,
): RenamePlan {
  const plans: FilePlan[] = [];
  const notes = new Map<string, RefactorNoteRow>();
  const note = (file: string, at: number, why: string): void => {
    const key = `${file}:${String(at)}:${why}`;
    if (!notes.has(key)) notes.set(key, { file, at, why });
  };

  const confined = !reachesProject(chosen);
  plan.scopeNote = confined
    ? chosen.nested
      ? `${chosen.file}, inside the definition that holds it`
      : `${chosen.file}, which is the file that keeps this name to itself`
    : chosen.member
      ? "the project, member spellings included"
      : "the project";

  for (const spelling of spellings) {
    const path = spelling.file.path;
    const home = path === chosen.file;

    if (!home && spelling.declarations.length > 0) {
      note(
        path,
        spelling.declarations[0]?.line ?? 0,
        `declares its own \`${asking.name}\``,
      );
      continue;
    }

    if (confined && !home) {
      note(
        path,
        spelling.sites[0]?.line ?? 0,
        `spells \`${asking.name}\`; the definition this call rewrote stands in ${chosen.file}`,
      );
      continue;
    }

    if (!home && !inScope(path, asking.scope)) continue;

    const keep: NameSite[] = [];
    for (const site of spelling.sites) {
      const why = reasonFor(
        site,
        spelling,
        chosen,
        asking,
        home,
        confined,
        declarers,
      );
      if (why === "") keep.push(site);
      else note(path, site.line, why);
    }

    if (keep.length === 0) continue;

    plans.push(
      planOf(
        spelling.file,
        keep.map((site) =>
          edit(
            site.start,
            site.end,
            asking.to,
            `${asking.name} at line ${String(site.line)}`,
          ),
        ),
        keep.length,
        roleNote(keep),
      ),
    );
  }

  return {
    ...plan,
    plans: plans.sort((left, right) => left.path.localeCompare(right.path)),
    notes: [...notes.values()].sort(
      (left, right) =>
        left.file.localeCompare(right.file) || left.at - right.at,
    ),
  };
}

function reasonFor(
  site: NameSite,
  spelling: Spelling,
  chosen: Chosen,
  asking: RenameAsking,
  home: boolean,
  confined: boolean,
  declarers: ReadonlySet<string>,
): string {
  if (confined && chosen.nested)
    if (site.start < chosen.scopeStart || site.end > chosen.scopeEnd)
      return "outside the definition that holds this name";

  if (site.role === "declaration" && !home)
    return "a definition of its own, not the one named";

  if (site.role === "held")
    return "a shorthand that names a property and a local at once: rewriting it would pick one reading";

  if (site.role === "member")
    return chosen.member || asking.members ? "" : "a member name";

  if (site.role === "alias")
    return chosen.alias && home
      ? ""
      : "the local name a file chose for an import";

  if (site.role === "source")
    return reachesAnotherModule(spelling, chosen, site, declarers)
      ? `it imports \`${asking.name}\` from ${reachedModuleOf(spelling, site)}, which declares its own`
      : "";

  return "";
}

// An import of a common name can reach a different symbol than the one named.
// When the module on the other side declares the name itself, the import names
// that one, and the rewrite holds its hand. A module the read never opened, or
// one reached through a re-export, counts as naming the same symbol: the read
// does not walk a chain of index files.
function reachesAnotherModule(
  spelling: Spelling,
  chosen: Chosen,
  site: NameSite,
  declarers: ReadonlySet<string>,
): boolean {
  const reached = reachedModuleOf(spelling, site);
  return reached !== "" && reached !== chosen.file && declarers.has(reached);
}

function reachedModuleOf(spelling: Spelling, site: NameSite): string {
  const clause = spelling.imports.find(
    (one) => one.start <= site.start && site.start <= one.end,
  );
  if (clause === undefined || !isRelative(clause.source)) return "";

  const absolute = resolveModule(spelling.file.absolute, clause.source);
  if (absolute === "") return "";

  return projectPathOf(spelling.file, absolute);
}

// The read knows the project root as the prefix it opened every file with.
function projectPathOf(file: SourceFile, absolute: string): string {
  const suffix = `/${file.path}`;
  if (!file.absolute.endsWith(suffix)) return "";
  const root = file.absolute.slice(0, -suffix.length);
  return absolute.startsWith(`${root}/`) ? absolute.slice(root.length + 1) : "";
}

const ROLE_ORDER: readonly SiteRole[] = [
  "declaration",
  "source",
  "alias",
  "use",
  "type",
  "member",
  "held",
];

export function roleNote(sites: readonly NameSite[]): string {
  const counts = new Map<SiteRole, number>();
  for (const site of sites)
    counts.set(site.role, (counts.get(site.role) ?? 0) + 1);

  return countNoteOf(counts, ROLE_ORDER);
}
