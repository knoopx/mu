import { definePlugin } from "../core/lib/plugin/manifest";
import { SNAPCOMPACT_IDENTITY } from "./identity";
import { snapcompactExtension } from "./lib/extension";

export const snapcompactPlugin = definePlugin(
  "snapcompact",
  SNAPCOMPACT_IDENTITY,
  (app) => {
    app.extensions.register(snapcompactExtension);
  },
);
