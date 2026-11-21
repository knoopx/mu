import type { TestProvider } from "../../../core/lib/testing/types";
import { bunProvider } from "./bunTest";
import { jestProvider } from "./jest";
import { vitestProvider } from "./vitest";

export const jsTestProviders: readonly TestProvider[] = [
  vitestProvider,
  bunProvider,
  jestProvider,
];
