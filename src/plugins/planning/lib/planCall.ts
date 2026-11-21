import { PLAN_TOOL } from "../constants";

/** Whether a tool name is the plan write-down, however the model spells it. */
export const isPlanTool = (name: string): boolean =>
  name.toLowerCase() === PLAN_TOOL;
