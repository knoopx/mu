import type { TestProvider } from "../../../core/lib/testing/types";
import { cargoProvider } from "./cargo";
import { goProvider } from "./goTest";
import { pytestProvider } from "./pytest";

export const unownedTestProviders: readonly TestProvider[] = [
  pytestProvider,
  cargoProvider,
  goProvider,
];
