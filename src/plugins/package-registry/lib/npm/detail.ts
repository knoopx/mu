import {
  MAX_DEPENDENCY_ROWS,
  MAX_KEYWORD_ROWS,
  MAX_README_CHARS,
  MAX_VERSION_ROWS,
} from "../../constants";
import { readJson } from "../registry/http";
import { dateOf } from "../../../core/lib/utils/measures";
import { payloadText } from "../../../core/lib/net/payload";
import { refusalOf } from "../../../core/lib/net/sourceRead";
import { readmeOpening } from "../registry/text";
import { npmDownloadsUrl, npmPackageUrl } from "../registry/urls";
import type {
  PackageDependency,
  PackageDetail,
  PackageRelease,
  DetailFigure,
} from "../../types";

interface NpmVersionRecord {
  name?: string;
  version?: string;
  description?: string;
  license?: string;
  homepage?: string;
  repository?: string | { url?: string; type?: string };
  engines?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  readme?: string;
  dist?: { fileCount?: number; unpackedSize?: number };
}

interface NpmPackagePayload {
  name?: string;
  description?: string;
  license?: string;
  homepage?: string;
  repository?: string | { url?: string; type?: string };
  keywords?: string[];
  maintainers?: { name?: string; email?: string }[];
  "dist-tags"?: Record<string, string>;
  versions?: Record<string, NpmVersionRecord>;
  time?: Record<string, string>;
  readme?: string;
}

interface NpmDownloadsPayload {
  downloads?: number;
}

interface DetailInput {
  signal?: AbortSignal;
  load?: Parameters<typeof readJson>[0]["load"];
}

const repositoryOf = (value: string | { url?: string } | undefined): string =>
  typeof value === "string" ? value.trim() : payloadText(value?.url);

function firstText(...values: (string | undefined)[]): string {
  for (const value of values) {
    const clean = payloadText(value);
    if (clean !== "") return clean;
  }
  return "";
}

function keywordsOf(payload: NpmPackagePayload): string[] {
  if (!Array.isArray(payload.keywords)) return [];
  return payload.keywords
    .filter((word) => typeof word === "string")
    .slice(0, MAX_KEYWORD_ROWS);
}

function maintainersOf(payload: NpmPackagePayload): string[] {
  return (payload.maintainers ?? [])
    .map((person) => payloadText(person?.name))
    .filter((name) => name !== "");
}

function requiresOf(record: NpmVersionRecord | undefined): string {
  const engines = record?.engines;
  if (engines === undefined) return "";
  return Object.entries(engines)
    .map(([name, range]) => `${name} ${range}`)
    .join(", ");
}

function dependenciesOf(
  record: NpmVersionRecord | undefined,
): PackageDependency[] {
  const deps = record?.dependencies;
  if (deps === undefined) return [];
  return Object.entries(deps)
    .map(([name, range]) => ({ name, range }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function releasesOf(
  payload: NpmPackagePayload,
  limit: number,
): { releases: PackageRelease[]; count: number } {
  const versions = payload.versions ?? {};
  const time = payload.time ?? {};
  const names = Object.keys(versions);
  const sorted = names
    .slice()
    .sort(
      (a, b) =>
        (Date.parse(time[b] ?? "") || 0) - (Date.parse(time[a] ?? "") || 0),
    );

  const releases = sorted.slice(0, limit).map((version) => {
    const record = versions[version];
    const files = record?.dist?.fileCount;
    return {
      version,
      publishedAt: dateOf(time[version] ?? ""),
      files:
        typeof files === "number" && files > 0 ? `${String(files)} files` : "",
      size: record?.dist?.unpackedSize ?? 0,
    };
  });

  return { releases, count: names.length };
}

export function detailOf(
  payload: NpmPackagePayload,
  asked: string,
): { detail: PackageDetail | null; error: string } {
  const versions = payload.versions ?? {};
  const names = Object.keys(versions);
  const latest = firstText(
    payload["dist-tags"]?.latest,
    names[names.length - 1],
  );
  const wanted = asked.trim();

  if (wanted !== "" && versions[wanted] === undefined)
    return {
      detail: null,
      error:
        `npm has no version ${wanted} of ${payloadText(payload.name)}` +
        (latest === "" ? "" : ` — the latest is ${latest}`),
    };

  const version = wanted === "" ? latest : wanted;
  const record = versions[version];
  if (record === undefined)
    return { detail: null, error: `npm has no record of ${version}` };

  const readme = readmeOpening(
    record.readme ?? payload.readme ?? "",
    MAX_README_CHARS,
  );

  const allDependencies = dependenciesOf(record);
  const dependencies = allDependencies.slice(0, MAX_DEPENDENCY_ROWS);
  const { releases, count } = releasesOf(payload, MAX_VERSION_ROWS);
  const time = payload.time ?? {};

  return {
    detail: {
      source: "npm",
      name: firstText(payload.name, names[0]),
      version,
      latest,
      summary: firstText(record.description, payload.description),
      license: firstText(record.license, payload.license),
      requires: requiresOf(record),
      homepage: firstText(record.homepage, payload.homepage),
      repository: firstText(
        repositoryOf(record.repository),
        repositoryOf(payload.repository),
      ),
      documentation: "",
      keywords: keywordsOf(payload),
      classifiers: [],
      classifiersOmitted: 0,
      dependencies,
      dependenciesOmitted: Math.max(
        0,
        allDependencies.length - dependencies.length,
      ),
      releases,
      releaseCount: count,
      sizeBytes: record.dist?.unpackedSize ?? 0,
      maintainers: maintainersOf(payload),
      publishedAt: dateOf(time[version] ?? ""),
      updatedAt: dateOf(time.modified ?? ""),
      readme: readme.text,
      readmeTruncated: readme.truncated,
      downloads: -1,
    },
    error: "",
  };
}

async function downloadsOf(
  name: string,
  signal?: AbortSignal,
  load?: DetailInput["load"],
): Promise<number> {
  const read = await readJson<NpmDownloadsPayload>({
    url: npmDownloadsUrl(name),
    signal,
    load,
  });
  const count = read.value?.downloads;
  return typeof count === "number" && Number.isFinite(count) ? count : -1;
}

export async function readNpmPackage({
  name,
  version,
  signal,
  load,
}: {
  name: string;
  version?: string;
} & DetailInput): Promise<DetailFigure> {
  const asked = (version ?? "").trim();
  const read = await readJson<NpmPackagePayload>({
    url: npmPackageUrl(name, asked),
    signal,
    load,
  });

  if (read.status !== "ok")
    return {
      source: "npm",
      name,
      version: asked,
      detail: null,
      ...refusalOf(
        read,
        `npm has no package named ${name} — search for the name with npm-search-packages`,
      ),
    };

  const payload = read.value ?? {};
  const { detail, error } = detailOf(payload, asked);
  if (detail === null)
    return {
      status: "not-found",
      source: "npm",
      name,
      version: asked,
      detail: null,
      error,
      elapsedMs: read.elapsedMs,
      cached: read.cached,
    };

  const downloads = await downloadsOf(detail.name, signal, load);

  return {
    status: "ok",
    source: "npm",
    name: detail.name,
    version: detail.version,
    detail: { ...detail, downloads },
    error: "",
    elapsedMs: read.elapsedMs,
    cached: read.cached,
  };
}
