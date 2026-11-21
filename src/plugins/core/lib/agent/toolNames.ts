export const ownsTool = (names: readonly string[], name: string): boolean =>
  names.includes(name.toLowerCase());
