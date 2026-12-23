export const pick = <T extends object>(from: T, keys: readonly (keyof T)[]) =>
	Object.fromEntries(keys.map((key) => [key, from[key]])) as Partial<T>;
