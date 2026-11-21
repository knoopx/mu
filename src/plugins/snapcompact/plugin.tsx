import { definePlugin } from "../core/lib/plugin/manifest";
import { snapcompactExtension } from "./lib/extension";

export const snapcompactPlugin = definePlugin(
  "snapcompact",
  {
    title: "Snapcompact",
    summary:
      "Keeps an archived conversation as pages the model can read again.",
    icon: "token",
    category: "session",
  },
  (app) => {
    app.extensions.register(snapcompactExtension);
  },
);
