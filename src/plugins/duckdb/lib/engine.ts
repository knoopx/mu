import { createRequire } from "node:module";
import * as engine from "@duckdb/duckdb-wasm/blocking";

const wasmAsset = createRequire(import.meta.url).resolve(
  "@duckdb/duckdb-wasm/dist/duckdb-eh.wasm",
);

export interface DuckSession {
  connection: engine.DuckDBConnection;

  version: string;
}

export class EngineUnavailable extends Error {}

const BUNDLES: engine.DuckDBBundles = {
  mvp: { mainModule: wasmAsset, mainWorker: "" },
  eh: { mainModule: wasmAsset, mainWorker: "" },
};

const CONFIG: engine.DuckDBConfig = {
  path: ":memory:",
  query: {
    castDecimalToDouble: true,
    castTimestampToDate: true,
  },
};

let bindings: engine.DuckDBBindings | null = null;
let bindingsOpening: Promise<engine.DuckDBBindings> | null = null;

let session: DuckSession | null = null;
let sessionOpening: Promise<DuckSession> | null = null;

let databaseOpen = false;

async function bindingsOf(): Promise<engine.DuckDBBindings> {
  if (bindings !== null) return bindings;

  bindingsOpening ??= (async () => {
    const features = await engine.getPlatformFeatures();
    if (!features.wasmExceptions) {
      throw new EngineUnavailable(
        "this build ships DuckDB's exception-handling WebAssembly bundle and this engine reports no Wasm exception support",
      );
    }
    const created = await engine.createDuckDB(
      BUNDLES,
      new engine.VoidLogger(),
      engine.NODE_RUNTIME,
    );
    await created.instantiate();
    return created;
  })();

  try {
    bindings = await bindingsOpening;
    return bindings;
  } catch (error) {
    bindingsOpening = null;
    throw error;
  }
}

export async function sessionDatabase(): Promise<DuckSession> {
  if (session !== null) return session;

  sessionOpening ??= (async () => {
    const db = await bindingsOf();
    if (databaseOpen) db.reset();
    db.open(CONFIG);
    databaseOpen = true;
    return { connection: db.connect(), version: db.getVersion() };
  })();

  try {
    session = await sessionOpening;
    return session;
  } catch (error) {
    sessionOpening = null;
    throw error;
  }
}

export function endSession(): void {
  if (session !== null) {
    try {
      session.connection.close();
    } catch {}
  }
  session = null;
  sessionOpening = null;
}

export function engineVersion(): string {
  return session?.version ?? "";
}
