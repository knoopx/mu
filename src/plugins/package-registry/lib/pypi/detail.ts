import {
  MAX_CLASSIFIER_ROWS,
  MAX_DEPENDENCY_ROWS,
  MAX_KEYWORD_ROWS,
  MAX_README_CHARS,
  MAX_RELEASE_ROWS,
} from "../../constants";
import { readJson } from "../registry/http";
import { dateOf } from "../../../core/lib/utils/measures";
import { payloadText } from "../../../core/lib/net/payload";
import { refusalOf } from "../../../core/lib/net/sourceRead";
import { readmeOpening } from "../registry/text";
import { pypiPackageUrl } from "../registry/urls";
import type {
  DetailFigure,
  PackageDependency,
  PackageDetail,
  PackageRelease,
} from "../../types";

interface PypiFile {
  filename?: string;
  packagetype?: string;
  size?: number;
  upload_time?: string;
}

interface PypiPayload {
  info?: {
    name?: string;
    summary?: string;
    version?: string;
    license?: string;
    license_expression?: string;
    requires_python?: string;
    author?: string;
    keywords?: string;
    classifiers?: string[];
    requires_dist?: string[];
    project_urls?: Record<string, string>;
    description?: string;
  };
  urls?: PypiFile[];
  releases?: Record<string, PypiFile[]>;
}

interface DetailInput {
  signal?: AbortSignal;
  load?: Parameters<typeof readJson>[0]["load"];
}

export function dependencyOf(line: string): PackageDependency | null {
  const match =
    /^\s*([A-Za-z0-9][A-Za-z0-9._-]*)\s*(\[[^\]]*\])?\s*([^;]*)/.exec(line);
  if (match === null) return null;
  const name = match[1] ?? "";
  if (name === "") return null;
  const range = (match[3] ?? "").trim();
  const marker = (line.split(";").slice(1).join(";") ?? "").trim();
  return {
    name,
    range: marker === "" ? range : `${range} (${marker})`.trim(),
  };
}

const wheelsOf = (
  files: PypiFile[],
): { wheels: number; sdists: number; size: number } => {
  let wheels = 0;
  let sdists = 0;
  let size = 0;
  for (const file of files) {
    const kind = payloadText(file?.packagetype).toLowerCase();
    if (kind === "bdist_wheel") wheels += 1;
    else if (kind === "sdist") sdists += 1;
    if (typeof file?.size === "number" && file.size > size) size = file.size;
  }
  return { wheels, sdists, size };
};

const filesLabel = (files: PypiFile[]): string => {
  const { wheels, sdists } = wheelsOf(files);
  const parts: string[] = [];
  if (wheels > 0)
    parts.push(`${String(wheels)} wheel${wheels === 1 ? "" : "s"}`);
  if (sdists > 0)
    parts.push(`${String(sdists)} sdist${sdists === 1 ? "" : "s"}`);
  const other = files.length - wheels - sdists;
  if (other > 0) parts.push(`${String(other)} other`);
  return parts.join(", ");
};

function releasesOf(
  payload: PypiPayload,
  limit: number,
): {
  releases: PackageRelease[];
  count: number;
} {
  const releases = payload.releases ?? {};
  const entries = Object.entries(releases)
    .map(([version, files]) => ({
      version,
      publishedAt: dateOf(files?.[0]?.upload_time ?? ""),
      at: Date.parse(files?.[0]?.upload_time ?? "") || 0,
      files: filesLabel(files ?? []),
      size: wheelsOf(files ?? []).size,
    }))
    .sort((a, b) => b.at - a.at);

  return {
    releases: entries
      .slice(0, limit)
      .map(({ version, publishedAt, files, size }) => ({
        version,
        publishedAt,
        files,
        size,
      })),
    count: entries.length,
  };
}

function urlsOf(projectUrls: Record<string, string> | undefined): {
  homepage: string;
  repository: string;
  documentation: string;
} {
  const find = (...keys: string[]): string => {
    for (const key of Object.entries(projectUrls ?? [])) {
      const label = key[0].trim().toLowerCase();
      if (keys.some((wanted) => label.includes(wanted))) return key[1].trim();
    }
    return "";
  };
  return {
    homepage: find("homepage", "home page"),
    repository: find("repository", "source", "github", "gitlab"),
    documentation: find("documentation", "docs", "changelog"),
  };
}

export function detailOf(
  payload: PypiPayload,
  asked: string,
): PackageDetail | null {
  const info = payload.info;
  if (info === undefined) return null;

  const version = payloadText(info.version);
  if (version === "") return null;
  if (asked !== "" && asked !== version) return null;

  const files = Array.isArray(payload.urls) ? payload.urls : [];
  const { releases, count } = releasesOf(payload, MAX_RELEASE_ROWS);
  const links = urlsOf(info.project_urls);
  const requiresDist = Array.isArray(info.requires_dist)
    ? info.requires_dist
        .map(dependencyOf)
        .filter((dep): dep is PackageDependency => dep !== null)
    : [];
  const classifiers = Array.isArray(info.classifiers)
    ? info.classifiers.slice(0, MAX_CLASSIFIER_ROWS)
    : [];
  const keywords = payloadText(info.keywords)
    .split(",")
    .map((word) => word.trim())
    .filter((word) => word !== "")
    .slice(0, MAX_KEYWORD_ROWS);
  const readme = readmeOpening(payloadText(info.description), MAX_README_CHARS);

  return {
    source: "pypi",
    name: payloadText(info.name) || "",
    version,
    latest: version,
    summary: payloadText(info.summary),
    license: payloadText(info.license_expression) || payloadText(info.license),
    requires: payloadText(info.requires_python),
    homepage: links.homepage,
    repository: links.repository,
    documentation: links.documentation,
    keywords,
    classifiers,
    classifiersOmitted: Math.max(
      0,
      (info.classifiers?.length ?? 0) - classifiers.length,
    ),
    dependencies: requiresDist.slice(0, MAX_DEPENDENCY_ROWS),
    dependenciesOmitted: Math.max(0, requiresDist.length - MAX_DEPENDENCY_ROWS),
    releases,
    releaseCount: count,
    sizeBytes: wheelsOf(files).size,
    maintainers:
      payloadText(info.author) === "" ? [] : [payloadText(info.author)],
    publishedAt: dateOf(files[0]?.upload_time ?? ""),
    updatedAt: releases[0]?.publishedAt ?? "",
    readme: readme.text,
    readmeTruncated: readme.truncated,
    downloads: -1,
  };
}

export async function readPypiPackage({
  name,
  version,
  signal,
  load,
}: {
  name: string;
  version?: string;
} & DetailInput): Promise<DetailFigure> {
  const asked = (version ?? "").trim();
  const read = await readJson<PypiPayload>({
    url: pypiPackageUrl(name, asked),
    signal,
    load,
  });

  if (read.status !== "ok")
    return {
      source: "pypi",
      name,
      version: asked,
      detail: null,
      ...refusalOf(
        read,
        `PyPI has no project named ${name}${asked === "" ? "" : ` at version ${asked}`} — search for it with pypi-search-packages`,
      ),
    };

  const detail = detailOf(read.value ?? {}, asked);
  if (detail === null)
    return {
      status: "not-found",
      source: "pypi",
      name,
      version: asked,
      detail: null,
      error:
        asked === ""
          ? `PyPI answered ${name} with no version`
          : `PyPI has no version ${asked} of ${name} — ask for it without a version to see what the latest is`,
      elapsedMs: read.elapsedMs,
      cached: read.cached,
    };

  return {
    status: "ok",
    source: "pypi",
    name: detail.name,
    version: detail.version,
    detail,
    error: "",
    elapsedMs: read.elapsedMs,
    cached: read.cached,
  };
}
