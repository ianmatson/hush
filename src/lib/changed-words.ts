import type { HighlightedToken } from '$lib/highlight';
import { splitRows, type HunkLines } from '$lib/shared/diff';

export interface TextRange {
	from: number;
	to: number;
}

export interface ChangedWords {
	old: TextRange[];
	new: TextRange[];
}

export interface MarkedPart {
	changed: boolean;
	tokens: HighlightedToken[];
}

const WORD = /[\p{L}\p{N}_]+|\s+|[^\p{L}\p{N}_\s]/gu;
const MAX_WORD_PAIRS = 250_000;
const MIN_KEPT_SHARE = 0.4;
const ISLAND_FACTOR = 4;

interface SharedText {
	old: number;
	new: number;
	text: string;
}

type WordPair = [old: number, new: number];

const inkOf = (text: string) => text.replace(/\s+/g, '').length;

function wordsOf(text: string): { text: string; at: number }[] {
	return [...text.matchAll(WORD)].map((match) => ({ text: match[0], at: match.index }));
}

function sharedStart(a: string[], b: string[]): number {
	let count = 0;
	while (count < a.length && count < b.length && a[count] === b[count]) count++;
	return count;
}

function longestSharedWords(a: string[], b: string[]): WordPair[] {
	if (a.length * b.length > MAX_WORD_PAIRS) return [];
	const width = b.length + 1;
	const sharedLength = new Uint32Array((a.length + 1) * width);
	for (let i = a.length - 1; i >= 0; i--)
		for (let j = b.length - 1; j >= 0; j--)
			sharedLength[i * width + j] =
				a[i] === b[j]
					? sharedLength[(i + 1) * width + j + 1] + a[i].length
					: Math.max(sharedLength[(i + 1) * width + j], sharedLength[i * width + j + 1]);
	const pairs: WordPair[] = [];
	let i = 0;
	let j = 0;
	while (i < a.length && j < b.length) {
		if (a[i] === b[j]) pairs.push([i++, j++]);
		else if (sharedLength[(i + 1) * width + j] >= sharedLength[i * width + j + 1]) i++;
		else j++;
	}
	return pairs;
}

const pairsFrom = (i: number, j: number, count: number) =>
	Array.from({ length: count }, (_, n): WordPair => [i + n, j + n]);

function sharedWords(a: string[], b: string[]): WordPair[] {
	const start = sharedStart(a, b);
	const end = sharedStart(a.slice(start).reverse(), b.slice(start).reverse());
	const middle = longestSharedWords(a.slice(start, a.length - end), b.slice(start, b.length - end));
	return [
		...pairsFrom(0, 0, start),
		...middle.map(([i, j]): WordPair => [start + i, start + j]),
		...pairsFrom(a.length - end, b.length - end, end)
	];
}

function sharedTexts(oldText: string, newText: string): SharedText[] {
	const oldWords = wordsOf(oldText);
	const newWords = wordsOf(newText);
	const pairs = sharedWords(
		oldWords.map((word) => word.text),
		newWords.map((word) => word.text)
	);
	const shared: SharedText[] = [];
	for (const [i, j] of pairs) {
		const { text, at } = oldWords[i];
		const last = shared.at(-1);
		if (last && changedBetween(last, { old: at, new: newWords[j].at, text }) === 0)
			last.text += text;
		else shared.push({ old: at, new: newWords[j].at, text });
	}
	return shared;
}

const changedBetween = (before: SharedText, after: SharedText) =>
	Math.max(after.old - before.old, after.new - before.new) - before.text.length;

function withoutIslands(shared: SharedText[], lineEnd: SharedText): SharedText[] {
	const lineStart: SharedText = { old: 0, new: 0, text: '' };
	const kept = shared.filter((run, i) => {
		const before = changedBetween(shared[i - 1] ?? lineStart, run);
		const after = changedBetween(run, shared[i + 1] ?? lineEnd);
		return ISLAND_FACTOR * inkOf(run.text) >= Math.min(before, after);
	});
	return kept.length === shared.length ? shared : withoutIslands(kept, lineEnd);
}

function rangesBetween(shared: SharedText[], side: 'old' | 'new'): TextRange[] {
	const ranges: TextRange[] = [];
	let from = 0;
	for (const run of shared) {
		if (run[side] > from) ranges.push({ from, to: run[side] });
		from = run[side] + run.text.length;
	}
	return ranges;
}

export function changedWords(oldText: string, newText: string): ChangedWords | null {
	const lineEnd: SharedText = { old: oldText.length, new: newText.length, text: '' };
	const shared = withoutIslands(sharedTexts(oldText, newText), lineEnd);
	const keptInk = shared.reduce((ink, run) => ink + inkOf(run.text), 0);
	const shorterInk = Math.min(inkOf(oldText), inkOf(newText));
	if (!keptInk || keptInk < MIN_KEPT_SHARE * shorterInk) return null;
	const ends = [...shared, lineEnd];
	return { old: rangesBetween(ends, 'old'), new: rangesBetween(ends, 'new') };
}

export function changedWordsIn(hunk: HunkLines): Map<number, TextRange[]> {
	const byLine = new Map<number, TextRange[]>();
	for (const { left, right } of splitRows(hunk)) {
		if (left?.line.kind !== 'del' || right?.line.kind !== 'add') continue;
		const changed = changedWords(left.line.text, right.line.text);
		if (!changed) continue;
		byLine.set(left.at, changed.old);
		byLine.set(right.at, changed.new);
	}
	return byLine;
}

export function markedParts(tokens: HighlightedToken[], changed: TextRange[]): MarkedPart[] {
	if (!changed.length) return [{ changed: false, tokens }];
	const edges = changed.flatMap(({ from, to }) => [from, to]);
	const parts: MarkedPart[] = [];
	let start = 0;
	for (const token of tokens) {
		const end = start + token.content.length;
		const cuts = [start, ...edges.filter((edge) => edge > start && edge < end), end];
		for (const [i, from] of cuts.slice(0, -1).entries()) {
			const piece = { ...token, content: token.content.slice(from - start, cuts[i + 1] - start) };
			const inChange = changed.some((range) => from >= range.from && from < range.to);
			const last = parts.at(-1);
			if (last?.changed === inChange) last.tokens.push(piece);
			else parts.push({ changed: inChange, tokens: [piece] });
		}
		start = end;
	}
	return parts;
}
