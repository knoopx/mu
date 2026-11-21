import { MAX_NAME_CHARS, NPM_REGISTRY_ROOT, PYPI_ROOT } from "../../constants";
import type { RegistrySource } from "../../types";

export interface PackageRef {
  name: string;
  error: string;
}

export function packageRefOf(source: RegistrySource, raw: string): PackageRef {
  const trimmed = raw.trim();
  if (trimmed === "")
    return { name: "", error: "missing required parameter: package" };
  if (trimmed.length > MAX_NAME_CHARS)
    return {
      name: trimmed,
      error: `that is not a package name: ${String(trimmed.length)} characters, past the ${String(MAX_NAME_CHARS)} a name may be`,
    };
  if (/\s/.test(trimmed))
    return {
      name: trimmed,
      error: `that is not a package name: “${trimmed}” has a space in it`,
    };
  if (trimmed.includes("..") || trimmed.includes("//"))
    return {
      name: trimmed,
      error: `that is not a package name: “${trimmed}” walks a path`,
    };
  if (trimmed.includes("/")) {
    if (source !== "npm")
      return {
        name: trimmed,
        error: `that is not a PyPI package name: “${trimmed}” has a slash, which only an npm scope uses`,
      };
    const at = trimmed.indexOf("/");
    const scope = trimmed.slice(0, at);
    if (
      !trimmed.startsWith("@") ||
      scope.length < 2 ||
      at !== trimmed.lastIndexOf("/")
    )
      return {
        name: trimmed,
        error: `that is not an npm package name: “${trimmed}” is not a single @scope/name`,
      };
  }

  const name =
    source === "pypi" ? trimmed.toLowerCase().replace(/[-_.]+/g, "-") : trimmed;
  if (name === "" || name === ".")
    return { name: trimmed, error: "that is not a package name" };

  return { name, error: "" };
}

const segment = (name: string): string => encodeURIComponent(name);

export const npmSearchUrl = (query: string, limit: number): string =>
  `${NPM_REGISTRY_ROOT}/-/v1/search?${new URLSearchParams({
    text: query,
    size: String(limit),
  }).toString()}`;

export const npmPackageUrl = (name: string, version?: string): string =>
  version === undefined || version.trim() === ""
    ? `${NPM_REGISTRY_ROOT}/${segment(name)}`
    : `${NPM_REGISTRY_ROOT}/${segment(name)}/${encodeURIComponent(version.trim())}`;

export const npmDownloadsUrl = (name: string): string =>
  `https://api.npmjs.org/downloads/point/last-week/${segment(name)}`;

export const pypiPackageUrl = (name: string, version?: string): string =>
  version === undefined || version.trim() === ""
    ? `${PYPI_ROOT}/pypi/${segment(name)}/json`
    : `${PYPI_ROOT}/pypi/${segment(name)}/${encodeURIComponent(version.trim())}/json`;

export const pypiSearchUrl = (query: string): string =>
  `${PYPI_ROOT}/search/?${new URLSearchParams({ q: query }).toString()}`;

export const packagePageUrl = (source: RegistrySource, name: string): string =>
  source === "npm"
    ? `https://www.npmjs.com/package/${segment(name)}`
    : `${PYPI_ROOT}/project/${segment(name)}/`;
