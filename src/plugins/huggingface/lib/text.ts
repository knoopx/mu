import { countLabel } from "../../core/lib/utils/measures";

export const parametersLabel = (parameters: number): string =>
  parameters <= 0 ? "" : `${countLabel(parameters)} params`;
