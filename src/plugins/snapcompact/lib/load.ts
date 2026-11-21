import type * as snapcompactPackage from "@oh-my-pi/snapcompact";

export type Snapcompact = typeof snapcompactPackage;

let loaded: Snapcompact | undefined;
let failed = false;

export async function loadSnapcompact(): Promise<Snapcompact | undefined> {
  if (loaded !== undefined) return loaded;
  if (failed) return undefined;
  try {
    loaded = (await import("@oh-my-pi/snapcompact")) as Snapcompact;
    return loaded;
  } catch {
    failed = true;
    return undefined;
  }
}
