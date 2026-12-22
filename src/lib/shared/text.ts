export const lowerFirstWord = (label: string) =>
	/^[A-Z][a-z ]/.test(label) ? label[0].toLowerCase() + label.slice(1) : label;
