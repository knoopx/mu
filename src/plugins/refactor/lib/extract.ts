import { existsSync } from "node:fs";

import { languageOfPath } from "../../core/lib/languages/source";
import { EDIT_LANGUAGES, MAX_REWRITE_FILES } from "../constants";
import { planOf, type FilePlan } from "./apply";
import { edit, importAnchor, wholeLine, type TextEdit } from "./edits";
import { mentionCount } from "./mentions";
import { collectFrom, SKIP_WORDS, type SourceFile } from "./parse";
import {
  clauseCuts,
  importLineOf,
  importsOf,
  quotesFor,
  isRelative,
  keepsExtensions,
  relativeSpecifier,
  resolveModule,
  type BoundSpec,
  type ImportEntry,
} from "./imports";
import {
  everyDeclaration,
  nameSites,
  type Declaration,
  type NameSite,
} from "./sites";
import { spellersOf } from "./spellers";
import { askedFileOf } from "./scope";
import type { RefactorNoteRow, RefactorSkippedRow } from "../types";

export interface ExtractAsking {
  name: string;
  file: string;
  at: number;
  into: string;
}

export interface ExtractPlan {
  error: string;

  name: string;
  from: string;
  at: number;
  kind: string;
  into: string;

  carries: string[];

  plans: FilePlan[];
  notes: RefactorNoteRow[];
  skipped: RefactorSkippedRow[];

  scanned: number;
  truncated: boolean;
}

interface Spelling {
  file: SourceFile;
  imports: ImportEntry[];
  declarations: Declaration[];
  sites: NameSite[];
}

// A name the moved statement reads, and the import that brought it in. The
// binding itself is kept, so the new file can write the line that brought it.
interface Carried {
  binding: BoundSpec;
  source: string;
}

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/u;
const SOURCE_SUFFIX = /\.(ts|tsx|js|jsx|mjs|cjs)$/u;

const refused = (plan: ExtractPlan, error: string): ExtractPlan => ({
  ...plan,
  error,
});

export async function planExtract(
  root: string,
  asking: ExtractAsking,
): Promise<ExtractPlan> {
  const name = asking.name.trim();
  const plan: ExtractPlan = {
    error: "",
    name,
    from: "",
    at: 0,
    kind: "",
    into: "",
    carries: [],
    plans: [],
    notes: [],
    skipped: [],
    scanned: 0,
    truncated: false,
  };

  if (!IDENTIFIER.test(name))
    return refused(
      plan,
      `\`${name}\` is not a name a definition can be looked up by`,
    );

  const listed = await spellersOf(root, name);
  plan.scanned = listed.scanned;
  plan.truncated = listed.truncated;
  plan.skipped = listed.skipped;

  const spellings = await readSpellings(listed.files, name, listed.skipped);
  const home = chooseDefinition(spellings, asking, plan);
  if (home.error !== "") return home;

  const origin = spellings.find((one) => one.file.path === home.from);
  if (origin === undefined)
    return refused(home, `${home.from} is not in the files this read opened`);

  const symbol = origin.declarations.find(
    (one) => one.name === name && one.line === home.at,
  );
  if (symbol === undefined)
    return refused(
      home,
      `no definition of \`${name}\` stands at ${home.from}:${String(home.at)}`,
    );

  const statementText = origin.file.text.slice(
    symbol.statementStart,
    symbol.statementEnd,
  );

  if (symbol.nested)
    return refused(
      home,
      `\`${name}\` is defined inside another definition in ${home.from}. Move the definition that holds it, or rename \`${name}\` where it stands.`,
    );

  if (/^export\s+default\b/u.test(statementText))
    return refused(
      home,
      `${home.from} holds \`${name}\` behind \`export default\`, which leaves no name for another file to import. Give the definition a name first.`,
    );

  // A statement binding more than one name at its own level would move them
  // all, which is not what one name asks for. Names bound inside the statement
  // — parameters, locals — travel with it and do not count here.
  const siblings = origin.declarations.filter(
    (one) =>
      !one.nested &&
      one.statementStart === symbol.statementStart &&
      one.statementEnd === symbol.statementEnd,
  );
  if (siblings.length > 1)
    return refused(
      home,
      `one statement in ${home.from} defines ${siblings.map((one) => `\`${one.name}\``).join(", ")} at once. Split it first, or \`${name}\` moves with the rest.`,
    );

  const target = targetPathOf(
    root,
    home.from,
    origin.file.path,
    name,
    asking.into,
  );
  if (target.error !== "") return refused(home, target.error);

  const keeps = keepsExtensions(origin.imports.map((one) => one.source));
  const toNew = relativeSpecifier(
    origin.file.absolute,
    `${root}/${target.path}`,
    keeps,
  );

  const leans = leansOnOf(origin, symbol, name);
  if (leans.blocked.length > 0)
    return refused(
      home,
      `the definition reads ${leans.blocked.map((one) => `\`${one}\``).join(", ")}, which ${home.from} keeps to itself. Export ${leans.blocked.length === 1 ? "it" : "them"} there first, or leave the definition where it stands.`,
    );

  const notes: RefactorNoteRow[] = [];
  const plans: FilePlan[] = [
    originPlan(origin, symbol, name, toNew),
    newFilePlan(root, target.path, origin, statementText, leans.carries, keeps),
    ...importerPlans(
      spellings,
      origin.file.absolute,
      `${root}/${target.path}`,
      home.from,
      target.path,
      name,
      notes,
    ),
  ];

  return {
    ...home,
    into: target.path,
    carries: leans.carries.map((one) => one.binding.local),
    plans,
    notes: notes.sort(
      (left, right) =>
        left.file.localeCompare(right.file) || left.at - right.at,
    ),
  };
}

async function readSpellings(
  files: readonly SourceFile[],
  name: string,
  skipped: RefactorSkippedRow[],
): Promise<Spelling[]> {
  const spellings: Spelling[] = [];

  for (const file of files) {
    const found = await collectFrom(file, (node) => ({
      imports: importsOf(node),
      declarations: everyDeclaration(node),
      sites: nameSites(node, name),
    }));

    if (!found.ok) {
      skipped.push({ file: file.path, why: SKIP_WORDS[found.reason] });
      continue;
    }

    spellings.push({
      file,
      imports: found.value.imports,
      declarations: found.value.declarations,
      sites: found.value.sites,
    });

    if (spellings.length >= MAX_REWRITE_FILES) break;
  }

  return spellings;
}

function chooseDefinition(
  spellings: Spelling[],
  asking: ExtractAsking,
  plan: ExtractPlan,
): ExtractPlan {
  const named = askedFileOf(
    spellings.map((one) => one.file.path),
    asking.file,
  );

  if (named.error !== "") return refused(plan, named.error);

  const found = spellings
    .flatMap((one) =>
      one.declarations
        .filter((symbol) => symbol.name === asking.name)
        .map((symbol) => ({ path: one.file.path, symbol })),
    )
    .filter(
      (hit) =>
        (named.file === "" || hit.path === named.file) &&
        (asking.at <= 0 || hit.symbol.line === asking.at),
    );

  if (found.length === 0)
    return refused(
      plan,
      `no file this read opens declares \`${asking.name}\`. A member name, an import alias, and a name spelled in a language the plugin does not rewrite are all outside this read.`,
    );

  if (found.length > 1)
    return refused(
      plan,
      `\`${asking.name}\` is declared in ${found
        .slice(0, 6)
        .map((hit) => `${hit.path}:${String(hit.symbol.line)}`)
        .join(
          ", ",
        )}. Name the file, or the line, so the move knows which one to lift.`,
    );

  const hit = found[0] as { path: string; symbol: Declaration };
  return {
    ...plan,
    from: hit.path,
    at: hit.symbol.line,
    kind: hit.symbol.kind,
  };
}

function targetPathOf(
  root: string,
  from: string,
  originPath: string,
  name: string,
  asked: string,
): { path: string; error: string } {
  const clean = asked.trim().replace(/^\.\//u, "");
  const withoutExtension =
    clean === "" ? besideTheOrigin(originPath, name) : clean;

  const path = SOURCE_SUFFIX.test(withoutExtension)
    ? withoutExtension
    : `${withoutExtension}${suffixOf(originPath)}`;

  if (
    languageOfPath(path) === null ||
    !EDIT_LANGUAGES.includes(languageOfPath(path) as never)
  )
    return {
      path,
      error: `${path} is not a file this plugin writes: name a .ts, .tsx, .js, .jsx, .mjs or .cjs file`,
    };

  if (existsSync(`${root}/${path}`))
    return {
      path,
      error: `${path} is already in the project. Name another file with \`into\` — this call writes a new one.`,
    };

  return { path, error: "" };
}

const suffixOf = (path: string): string => {
  const found = SOURCE_SUFFIX.exec(path)?.[0] ?? "";
  return found === "" ? ".ts" : found;
};

const besideTheOrigin = (from: string, name: string): string => {
  const folder = from.includes("/") ? from.slice(0, from.lastIndexOf("/")) : "";
  const base = name
    .replace(/([a-z0-9])([A-Z])/gu, "$1-$2")
    .replace(/([A-Z]+)([A-Z][a-z])/gu, "$1-$2")
    .toLowerCase();
  return `${folder === "" ? "" : `${folder}/`}${base}`;
};

// What the moved text leans on: the names the origin file brings in, which the
// new file has to bring in too, and the names the origin file keeps to itself,
// which it cannot.
function leansOnOf(
  origin: Spelling,
  symbol: Declaration,
  name: string,
): { carries: Carried[]; blocked: string[] } {
  const moved = origin.file.text.slice(
    symbol.statementStart,
    symbol.statementEnd,
  );

  const bound = new Set(
    origin.declarations
      .filter(
        (one) =>
          one.statementStart >= symbol.statementStart &&
          one.statementEnd <= symbol.statementEnd,
      )
      .map((one) => one.name),
  );
  bound.add(name);

  const carries: Carried[] = [];
  for (const entry of origin.imports) {
    if (entry.reexport) continue;
    for (const binding of entry.bindings) {
      if (binding.kind === "star" || bound.has(binding.local)) continue;
      if (mentionCount(moved, binding.local) === 0) continue;
      carries.push({
        binding,
        source: entry.source,
      });
    }
  }

  const carried = new Set(carries.map((one) => one.binding.local));
  const blocked: string[] = [];
  for (const one of origin.declarations) {
    if (one.exported || carried.has(one.name) || bound.has(one.name)) continue;
    if (
      one.statementStart >= symbol.statementStart &&
      one.statementEnd <= symbol.statementEnd
    )
      continue;
    if (mentionCount(moved, one.name) === 0) continue;
    blocked.push(one.name);
  }

  return {
    carries: carries.sort((left, right) =>
      left.binding.local.localeCompare(right.binding.local),
    ),
    blocked: [...new Set(blocked)].sort(),
  };
}

function originPlan(
  origin: Spelling,
  symbol: Declaration,
  name: string,
  toNew: string,
): FilePlan {
  const text = origin.file.text;
  const place = wholeLine(text, {
    start: symbol.statementStart,
    end: symbol.statementEnd,
  });

  const edits: TextEdit[] = [
    edit(place.start, place.end, "", `lifted \`${name}\` out`),
  ];

  const left = origin.sites.filter(
    (site) =>
      site.role !== "declaration" &&
      (site.start < symbol.statementStart || site.start >= symbol.statementEnd),
  );

  if (left.length > 0) {
    const anchor = importAnchor(text, importAnchorEnd(text, origin.imports));
    edits.push(
      edit(
        anchor,
        anchor,
        `import { ${name} } from "${toNew}";\n`,
        `import \`${name}\` back in`,
      ),
    );
  }

  return planOf(origin.file, edits, left.length + 1, `${name} moved out`);
}

const importAnchorEnd = (
  text: string,
  imports: readonly ImportEntry[],
): number =>
  imports.reduce(
    (top, entry) =>
      Math.max(
        top,
        wholeLine(text, { start: entry.start, end: entry.end }).end,
      ),
    0,
  );

function newFilePlan(
  root: string,
  into: string,
  origin: Spelling,
  statementText: string,
  carries: readonly Carried[],
  keeps: boolean,
): FilePlan {
  // The names the moved statement reads come from the modules the old file
  // named, by a path rebased for where the new file stands. Names sharing a
  // module share a line.
  const quote = quotesFor(origin.file.text);
  const bySource = new Map<string, BoundSpec[]>();
  for (const one of carries) {
    const absolute = resolveModule(origin.file.absolute, one.source);
    const spec =
      absolute === "" || !isRelative(one.source)
        ? one.source
        : relativeSpecifier(`${root}/${into}`, absolute, keeps);
    const held = bySource.get(spec);
    if (held === undefined) bySource.set(spec, [one.binding]);
    else held.push(one.binding);
  }

  const lines = [...bySource.entries()]
    .sort((left, right) => left[0].localeCompare(right[0]))
    .map(([spec, bindings]) => importLineOf(bindings, spec, quote));

  const body = statementText.startsWith("export ")
    ? statementText
    : `export ${statementText}`;
  const content = [...lines, "", body].join("\n").replace(/\n{3,}/gu, "\n\n");

  return {
    path: into,
    absolute: `${root}/${into}`,
    language: origin.file.language,
    text: "",
    edits: [
      edit(
        0,
        0,
        `${content.startsWith("\n") ? content.slice(1) : content}\n`,
        "the new file",
      ),
    ],
    sites: 1,
    note: `the new file opens \`${leadingWordsOf(body)}\``,
  };
}

const leadingWordsOf = (body: string): string =>
  body.split(/\s+/u).slice(0, 3).join(" ");

function importerPlans(
  spellings: readonly Spelling[],
  originAbsolute: string,
  targetAbsolute: string,
  from: string,
  into: string,
  name: string,
  notes: RefactorNoteRow[],
): FilePlan[] {
  const plans: FilePlan[] = [];
  // The name now lives in the new file, so an importer reaches it there.

  for (const spelling of spellings) {
    if (spelling.file.path === from) continue;

    const keeps = keepsExtensions(spelling.imports.map((one) => one.source));
    const spec = relativeSpecifier(
      spelling.file.absolute,
      targetAbsolute,
      keeps,
    );

    const reaching = spelling.imports.filter(
      (clause) =>
        clause.sourceStart > 0 &&
        resolveModule(spelling.file.absolute, clause.source) === originAbsolute,
    );

    if (reaching.length === 0) continue;

    const edits: TextEdit[] = [];
    let moved = 0;

    for (const clause of reaching) {
      const named = clause.bindings.filter(
        (binding) => binding.imported === name,
      );
      const others = clause.bindings.filter(
        (binding) => binding.imported !== name,
      );

      for (const binding of clause.bindings)
        if (binding.kind === "namespace")
          notes.push({
            file: spelling.file.path,
            at: clause.line,
            why: `reaches \`${name}\` through \`import * as ${binding.local}\`, which this call cannot repoint`,
          });

      if (clause.reexport && others.some((binding) => binding.kind === "star"))
        notes.push({
          file: spelling.file.path,
          at: clause.line,
          why: `re-exports everything ${from} holds; the moved name no longer comes through it`,
        });

      if (named.length === 0) continue;
      moved += named.length;

      if (others.length === 0) {
        edits.push(
          edit(
            clause.sourceStart,
            clause.sourceEnd,
            spec,
            `now reaches ${name} through ${into}`,
          ),
        );
        continue;
      }

      const insertAt = wholeLine(spelling.file.text, {
        start: clause.start,
        end: clause.end,
      }).end;

      // The names that moved are cut out of this list, and one line is written
      // in their place carrying them all, aliases and `type` included.
      const locals = named.map((binding) => binding.local);
      edits.push(
        ...clauseCuts(spelling.file.text, clause, locals).map((place) =>
          edit(place.start, place.end, "", `take \`${name}\` out of that list`),
        ),
      );
      edits.push(
        edit(
          insertAt,
          insertAt,
          `${importLineOf(named, spec, quotesFor(spelling.file.text), clause.reexport ? "export" : "import")}\n`,
          `carry \`${name}\` to ${into}`,
        ),
      );
    }

    if (moved === 0 || edits.length === 0) continue;

    plans.push(
      planOf(spelling.file, edits, moved, `imports ${name} from ${into}`),
    );
  }

  return plans;
}
