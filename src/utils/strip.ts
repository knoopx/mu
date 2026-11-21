const OSC_RE = /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g;
const CSI_RE = /\x1b\[[0-9;?]*[ -/]*[\x40-\x7e]/g;
const ESC_RE = /\x1b[^[\\]/g;

// A sequence a chunk cut in half: an OSC still waiting for its terminator, a CSI
// still waiting for its final byte, or a lone escape at the very end.
const OSC_OPEN_RE = /\x1b\][^\x07\x1b]*\x1b?$/;
const CSI_OPEN_RE = /\x1b\[[0-9;?]*[ -/]*$/;
const ESC_OPEN_RE = /\x1b$/;

// Control characters the log cannot hold. Tab and newline stay; a carriage
// return goes with them, so a bar that rewrote its own line leaves one line.
const CONTROL_RE = /[\x00-\x08\x0b\x0c\x0e-\x1f\ufff9-\ufffb]/g;

// How far back a chunk is searched for a sequence left open. A program that
// never closed a sequence is not given an ever-growing hold: past this length the
// text is cleaned as it stands.
const MAX_OPEN_TERMINAL_SEQUENCE = 256;

export function stripTerminalSequences(text: string): string {
  return text.replace(OSC_RE, "").replace(CSI_RE, "").replace(ESC_RE, "");
}

/**
 * Text the log can hold: no terminal sequences, no control characters, and no
 * carriage returns left over from a line a program rewrote.
 */
export function cleanTerminalText(text: string): string {
  return stripTerminalSequences(text)
    .replace(CONTROL_RE, "")
    .replace(/\r/g, "");
}

/**
 * Where a chunk of a stream ends safely.
 *
 * A program writes the bytes the terminal would read, so a sequence can end at
 * the chunk boundary with only half of itself there. The head is text the log
 * can hold now; the tail is the half-sequence, kept and joined to the next chunk
 * so the pair is read as one sequence.
 */
export function splitIncompleteTerminalSuffix(text: string): {
  safe: string;

  pending: string;
} {
  if (!text.includes("\x1b")) return { safe: text, pending: "" };

  const windowStart = Math.max(0, text.length - MAX_OPEN_TERMINAL_SEQUENCE);
  const tail = text.slice(windowStart);
  const match =
    OSC_OPEN_RE.exec(tail) ?? CSI_OPEN_RE.exec(tail) ?? ESC_OPEN_RE.exec(tail);
  if (match === null || match[0] === "") return { safe: text, pending: "" };

  const splitAt = windowStart + match.index;
  return { safe: text.slice(0, splitAt), pending: text.slice(splitAt) };
}

/**
 * The cleaner a stream of output chunks passes on its way to the log.
 *
 * Each `push` answers the text that is safe to show now, holding back only a
 * sequence the chunk cut in half; `flush` answers the rest when the stream ends.
 * So no row ever draws an escape sequence, however the output happened to be
 * cut up.
 */
export interface TerminalChunkCleaner {
  push(chunk: string): string;

  flush(): string;
}

export function terminalChunkCleaner(): TerminalChunkCleaner {
  let held = "";

  return {
    push: (chunk: string): string => {
      if (held === "" && !chunk.includes("\x1b"))
        return cleanTerminalText(chunk);

      const { safe, pending } = splitIncompleteTerminalSuffix(held + chunk);
      held = pending;
      return cleanTerminalText(safe);
    },

    flush: (): string => {
      const rest = held;
      held = "";
      return cleanTerminalText(rest);
    },
  };
}
