import type {
  ContextEvent,
  ExtensionAPI,
  ExtensionFactory,
} from "@earendil-works/pi-coding-agent";

import { ARCHIVE_MESSAGE_TYPE } from "../constants";
import type { SnapcompactConfig } from "../types";
import { latestSnapcompactDetails } from "./archive";
import { readSnapcompactConfig } from "./config";
import { loadSnapcompact } from "./load";
import { planSnapcompact } from "./plan";
import { readerSeesImages } from "./reader";
import { archiveMessage, replayArchive } from "./replay";

export const snapcompactExtension: ExtensionFactory = (
  pi: ExtensionAPI,
): void => {
  let config: SnapcompactConfig = readSnapcompactConfig();

  pi.on("session_start", (_event, ctx) => {
    config = readSnapcompactConfig();
  });

  pi.on("session_before_compact", async (event, ctx) => {
    if (!config.enabled) return undefined;
    const model = ctx.model;
    if (model === undefined || !readerSeesImages(model)) return undefined;

    if (event.customInstructions !== undefined) return undefined;

    const snap = await loadSnapcompact();
    if (snap === undefined) return undefined;

    const previous = latestSnapcompactDetails(event.branchEntries);
    const plan = await planSnapcompact(snap, event.preparation, {
      model,
      config,
      previous,
    }).catch(() => undefined);
    if (plan === undefined || event.signal.aborted) return undefined;

    if (plan.pass.frames === 0) return undefined;

    return {
      compaction: {
        summary: plan.summary,
        firstKeptEntryId: plan.firstKeptEntryId,
        tokensBefore: plan.tokensBefore,
        details: plan.details,
      },
    };
  });

  pi.on("context", async (event, ctx) => {
    const details = latestSnapcompactDetails(
      ctx.sessionManager.buildContextEntries(),
    );
    if (details === undefined) return undefined;

    const index = event.messages.findIndex(
      (message) => message.role === "compactionSummary",
    );
    if (index < 0) return undefined;
    if (
      event.messages.some(
        (message) =>
          message.role === "custom" &&
          message.customType === ARCHIVE_MESSAGE_TYPE,
      )
    ) {
      return undefined;
    }

    const model = ctx.model;
    if (model === undefined) return undefined;

    const snap = await loadSnapcompact();
    if (snap === undefined) return undefined;

    const archived = event.messages[index];
    if (archived?.role !== "compactionSummary") return undefined;

    const blocks = replayArchive(snap, details, archived.summary, model);
    const messages: ContextEvent["messages"] = [...event.messages];
    messages.splice(index, 1, archiveMessage(blocks, archived.timestamp));
    return { messages };
  });
};
