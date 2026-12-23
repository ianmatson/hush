const WORD_BREAKS = [...' /:._-#(@'];
const WHOLE_START = 1;
const WORD_START = 0.75;
const INSIDE = 0.5;
const NO_MATCH = 0;

export function matchScore(text: string, wanted: string): number {
	if (text.startsWith(wanted)) return WHOLE_START;
	if (WORD_BREAKS.some((before) => text.includes(before + wanted))) return WORD_START;
	return text.includes(wanted) ? INSIDE : NO_MATCH;
}

export function optionScore(value: string, search: string, keywords: string[] = []): number {
	const wanted = search.trim().toLowerCase();
	return Math.max(...[...keywords, value].map((text) => matchScore(text.toLowerCase(), wanted)));
}
