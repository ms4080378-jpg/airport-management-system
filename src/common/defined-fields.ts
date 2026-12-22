// Modern class fields exist with undefined values after plainToInstance.
// An omitted patch field must never replace a stored value with undefined.
export function definedFields<T extends object>(input: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(input).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}
