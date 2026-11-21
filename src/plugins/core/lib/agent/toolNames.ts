export const ownsCommand = (names: readonly string[], name: string): boolean =>
  names.includes(name.toLowerCase());
