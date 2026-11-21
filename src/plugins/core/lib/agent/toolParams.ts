export function definedFields<T extends Record<string, unknown>>(
  given: T,
): Partial<T> {
  const named: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(given))
    if (value !== undefined) named[key] = value;
  return named as Partial<T>;
}
