export const MAX_NAME_CHARS = 40;

export const lowerFirstWord = (label: string) =>
	/^[A-Z][a-z ]/.test(label) ? label[0].toLowerCase() + label.slice(1) : label;

export const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const listed = (parts: string[], joiner: 'and' | 'or') =>
	parts.length < 2
		? (parts[0] ?? '')
		: `${parts.slice(0, -1).join(', ')} ${joiner} ${parts.at(-1)}`;

export const counted = (n: number, one: string, many = `${one}s`) =>
	`${n.toLocaleString()} ${n === 1 ? one : many}`;
