import {
  type AgentAvailableModel,
  AgentBridge,
  type AgentModel,
  type ThinkingLevel,
} from "../../src/plugins/core/lib/agent/agentService";

export const LOCAL_MODEL = {
  provider: "local",
  id: "ostfralla/Qwen3.8-27B",
  name: "Qwen3.8 27B · llama.cpp",
} as unknown as AgentModel;

const model = (
  provider: string,
  id: string,
  name: string,
): AgentAvailableModel =>
  ({ provider, id, name }) as unknown as AgentAvailableModel;

export const AVAILABLE_MODELS: AgentAvailableModel[] = [
  model("local", "ostfralla/Qwen3.8-27B", "Qwen3.8 27B · llama.cpp"),
  model("openrouter", "anthropic/claude-sonnet-4.5", "Claude Sonnet 4.5"),
  model("openai-codex", "gpt-5.3-codex", "GPT-5.3-Codex"),
  model("openrouter", "google/gemini-3-pro", "Gemini 3 Pro"),
  model("deepseek", "deepseek-v4-pro", "DeepSeek V4 Pro"),
];

export const MOCK_BRIDGE = {
  model: LOCAL_MODEL,
  thinkingLevel: "xhigh" as ThinkingLevel,
  availableModels: AVAILABLE_MODELS,
  thinkingLevels: [
    "off",
    "low",
    "medium",
    "high",
    "xhigh",
    "max",
  ] as ThinkingLevel[],
} as unknown as AgentBridge;
