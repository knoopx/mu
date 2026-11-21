import { Listeners } from "../utils/observer";
import { readFileSync, writeFileSync } from "node:fs";
import { displayPath, muDir, muPathUnder, muStateDir } from "../utils/paths";

export const ALWAYS_ARMED = "core";

export interface PluginArmState {
  disabled: string[];
}

const INDENT = 2;

const pluginArmPath = (env: NodeJS.ProcessEnv = process.env): string =>
  muPathUnder(muStateDir(env), "plugins.json");

function readPluginArmState(
  env: NodeJS.ProcessEnv = process.env,
): PluginArmState {
  try {
    const raw = JSON.parse(readFileSync(pluginArmPath(env), "utf8")) as unknown;
    const list = (raw as { disabled?: unknown })?.disabled;
    if (!Array.isArray(list)) return { disabled: [] };
    return {
      disabled: list
        .filter(
          (name): name is string =>
            typeof name === "string" && name.trim() !== "",
        )
        .filter((name) => name !== ALWAYS_ARMED),
    };
  } catch {
    return { disabled: [] };
  }
}

function savePluginArmState(
  disabled: readonly string[],
  env: NodeJS.ProcessEnv = process.env,
): string {
  try {
    muDir(muStateDir(env));
    writeFileSync(
      pluginArmPath(env),
      `${JSON.stringify({ disabled: [...disabled].sort() }, null, INDENT)}\n`,
      "utf8",
    );
    return "";
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

type Listener = () => void;

class PluginArmStore {
  private disabled: Set<string>;
  private env: NodeJS.ProcessEnv;
  private listeners = new Listeners();
  private snapshot: PluginArmState;

  constructor(env: NodeJS.ProcessEnv = process.env) {
    this.env = env;
    this.disabled = new Set(readPluginArmState(env).disabled);
    this.snapshot = { disabled: [...this.disabled] };
  }

  subscribe = this.listeners.subscribe;

  getSnapshot = (): PluginArmState => this.snapshot;

  isOn(name: string): boolean {
    return name === ALWAYS_ARMED || !this.disabled.has(name);
  }

  disabledNames(): string[] {
    return [...this.disabled];
  }

  toggle(name: string): string {
    if (name === ALWAYS_ARMED)
      return "core is the window itself — switching it off leaves no way to pick a model";

    const wasOff = this.disabled.has(name);
    if (wasOff) this.disabled.delete(name);
    else this.disabled.add(name);

    const failure = savePluginArmState([...this.disabled], this.env);
    this.publish();

    if (failure !== "")
      return `${name} switched for this start only — mu could not write ${pluginArmFile(this.env)}: ${failure}`;

    return wasOff
      ? `${name} is armed — restart mu to load it back`
      : `${name} is off — restart mu to take its tools and panels away`;
  }

  private publish(): void {
    this.snapshot = { disabled: [...this.disabled] };
    this.listeners.notify();
  }
}

export const pluginArming = new PluginArmStore();

export const pluginArmFile = (env: NodeJS.ProcessEnv = process.env): string =>
  displayPath(pluginArmPath(env), env);
