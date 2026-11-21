import type { ToastFn } from "adwaita-gpuix";
import { composeSurfaceOf, paneServicesOf } from "../plugin/surfaces";
import type { PluginHost } from "../plugin/host";
import { ascendMode, type ComposerMode, type ComposerTarget } from "./mode";

export interface ComposeSubmitContext {
  host: PluginHost;

  mode: ComposerMode;

  panelState: ReadonlyMap<ComposerTarget, unknown>;

  toast: ToastFn;

  setMode(mode: ComposerMode): void;
}

/**
 * Answers the line of a draft composer: the words go to the panel that stood
 * the composer, and the panel says what became of them. A line the panel refuses
 * leaves the draft composer standing with its words, so they can be mended; a
 * written one steps back to the band the composer was stood out of.
 */
export function submitComposerDraft(
  target: ComposerTarget,
  text: string,
  ctx: ComposeSubmitContext,
): void {
  const surface = composeSurfaceOf(ctx.host, target);
  if (surface === null) return;

  const answer = surface.submit(text, ctx.panelState.get(target), {
    toast: ctx.toast,
    paneServices: paneServicesOf(ctx.host, target, ctx.panelState),
  });

  void Promise.resolve(answer).then((figure) => {
    if (figure.notice !== "") ctx.toast(figure.notice);
    if (figure.wrote) ctx.setMode(ascendMode(ctx.mode));
  });
}
