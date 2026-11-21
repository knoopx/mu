export interface ExtensionLoaderResult {
  getExtensions(): { errors?: readonly { path: string; error: string }[] };
}

export function droppedExtensionMessageOf(path: string, error: string): string {
  return `${path} did not load: ${error} — its tools, panels and hooks are missing from this session`;
}

export function droppedExtensionsOf(
  loader: ExtensionLoaderResult,
): { type: "error"; message: string }[] {
  return (loader.getExtensions().errors ?? []).map(({ path, error }) => ({
    type: "error" as const,
    message: droppedExtensionMessageOf(path, error),
  }));
}
