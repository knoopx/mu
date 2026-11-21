const NATIVE_LIBRARY_ENV = "NAPI_RS_NATIVE_LIBRARY_PATH";

const NODE_PATH_ENV = "NODE_PATH";

let launched: NodeJS.ProcessEnv = {};

export function retireNativeLibraryEnv(): void {
  const native = process.env[NATIVE_LIBRARY_ENV];
  if (native !== undefined) launched[NATIVE_LIBRARY_ENV] = native;
  const nodePath = process.env[NODE_PATH_ENV];
  if (nodePath !== undefined) launched[NODE_PATH_ENV] = nodePath;
  delete process.env[NATIVE_LIBRARY_ENV];
}

export function withoutMuLoaderEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const copy = { ...env };
  delete copy[NATIVE_LIBRARY_ENV];
  delete copy[NODE_PATH_ENV];
  return copy;
}

export const withMuLoaderEnv = (env: NodeJS.ProcessEnv): NodeJS.ProcessEnv => ({
  ...env,
  ...launched,
});
