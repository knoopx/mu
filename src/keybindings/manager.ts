import type { KeybindingConflict, KeybindingDefinitions } from "./definitions";
import { APP_KEYBINDINGS } from "./definitions";
import { keyCodes, matchesKey, type KeyEvent } from "../keys";

export interface KeybindingsConfig {
  bindings?: Record<string, string>;
}
export interface Keybindings {
  get: (id: string) => string;
  has: (id: string) => boolean;
  chord: (id: string) => string[];
  matches: (event: KeyEvent, id: string) => boolean;
}

class KeybindingsManager implements Keybindings {
  private readonly keys: Map<string, string>;
  private readonly definitions: KeybindingDefinitions;

  constructor(definitions: KeybindingDefinitions, config?: KeybindingsConfig) {
    this.definitions = definitions;
    this.keys = new Map<string, string>();
    for (const entries of Object.values(definitions)) {
      for (const entry of entries) this.keys.set(entry.id, entry.key);
    }
    for (const [id, key] of Object.entries(config?.bindings ?? {}))
      this.keys.set(id, key);
  }

  get(id: string): string {
    const key = this.keys.get(id);
    if (key === undefined)
      throw new Error(`KeybindingsManager: unknown binding: ${id}`);
    return key;
  }

  has(id: string): boolean {
    return this.keys.has(id);
  }

  matches(event: KeyEvent, id: string): boolean {
    return matchesKey(event, this.get(id));
  }

  chord(id: string): string[] {
    return keyCodes(this.get(id));
  }

  conflicts(): KeybindingConflict[] {
    // A chord is answered by the surface that holds focus, so one chord in
    // two groups routes to two contexts and collides with nothing. Two
    // bindings in one group sharing a chord are a collision. Config overrides
    // count: the effective chord of each binding is the one compared.
    const out: KeybindingConflict[] = [];
    for (const entries of Object.values(this.definitions)) {
      const byKey = new Map<string, string[]>();
      for (const entry of entries) {
        const key = this.keys.get(entry.id) ?? entry.key;
        const ids = byKey.get(key);
        if (ids === undefined) byKey.set(key, [entry.id]);
        else ids.push(entry.id);
      }
      for (const [key, ids] of byKey) {
        for (let i = 0; i < ids.length; i++) {
          for (let j = i + 1; j < ids.length; j++)
            out.push({ id: ids[i], key, with: ids[j] });
        }
      }
    }
    return out;
  }
}

export function hasChord(id: string): boolean {
  return getKeybindings().has(id);
}

let globalManager: KeybindingsManager | undefined;
export function getKeybindings(): KeybindingsManager {
  if (globalManager === undefined)
    globalManager = new KeybindingsManager(APP_KEYBINDINGS);
  return globalManager;
}
