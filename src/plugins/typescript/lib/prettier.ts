import { within } from "../../core/lib/checks/run";
import type { Formatter } from "../../core/lib/checks/types";
import { extensionOf } from "../../core/lib/files/extension";
import {
  FORMATTABLE,
  PRETTIER_ARGS,
  PRETTIER_BINARY,
  PRETTIER_BUDGET_MS,
  PRETTIER_FILE_TIMEOUT_MS,
} from "../constants";

export const prettierFormatter: Formatter = {
  id: "prettier",

  handles: (path) => FORMATTABLE.includes(extensionOf(path)),

  async format(files, cwd, run) {
    const batch = Promise.all(
      files.map((file) =>
        run(
          PRETTIER_BINARY,
          [...PRETTIER_ARGS, file],
          cwd,
          PRETTIER_FILE_TIMEOUT_MS,
        ).catch(() => null),
      ),
    );

    await within(batch, PRETTIER_BUDGET_MS);
  },
};
