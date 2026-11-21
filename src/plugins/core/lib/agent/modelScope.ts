import {
  type ModelRuntime,
  resolveModelScopeWithDiagnostics,
  type ScopedModel,
} from "@earendil-works/pi-coding-agent";

export interface EnabledModelScope {
  models: ScopedModel[];

  warnings: string[];
}

type CatalogueModel = ScopedModel["model"];

export async function enabledModelScope(
  patterns: readonly string[] | undefined,
  catalogue: () => readonly CatalogueModel[],
): Promise<EnabledModelScope> {
  if (!patterns || patterns.length === 0) return { models: [], warnings: [] };

  const runtime = {
    getAvailable: async () => catalogue(),
  } as Pick<ModelRuntime, "getAvailable"> as ModelRuntime;
  const resolved = await resolveModelScopeWithDiagnostics(
    [...patterns],
    runtime,
  );
  return {
    models: resolved.scopedModels,
    warnings: resolved.diagnostics.map((diagnostic) => diagnostic.message),
  };
}

export function inScope<TModel>(
  scoped: readonly { model: TModel }[],
  every: readonly TModel[],
): TModel[] {
  return scoped.length > 0 ? scoped.map((entry) => entry.model) : [...every];
}
