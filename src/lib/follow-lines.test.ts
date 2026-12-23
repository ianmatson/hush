import { describe, expect, it } from 'vitest';
import { followLineElement, followLines } from './follow-lines';
import { lineElementId, parsePatch, type LineRange, type PullFile } from './shared/diff';

const added = (...lines: string[]) =>
	[`@@ -0,0 +1,${lines.length} @@`, ...lines.map((line) => `+${line}`)].join('\n');

const textAt = (patch: string, range: LineRange | null) =>
	range &&
	parsePatch(patch)
		[range.hunk].lines.slice(range.from, range.to + 1)
		.map((line) => line.text);

const line = (at: number) => ({ hunk: 0, from: at, to: at });

describe('followLines', () => {
	it('finds a line that moved down', () => {
		const after = added('new', 'new', 'a', 'b', 'c');
		expect(textAt(after, followLines(added('a', 'b', 'c'), after, line(1)))).toEqual(['b']);
	});

	it('tells equal lines apart by the lines around them', () => {
		const before = added('if a {', '}', 'if b {', '}');
		const after = added('if new {', '}', 'if a {', '}', 'if b {', '}');
		expect(followLines(before, after, line(1))).toEqual(line(3));
		expect(followLines(before, after, line(3))).toEqual(line(5));
	});

	it('goes to the line that replaced a changed line', () => {
		const after = added('new', 'a', 'better b', 'c');
		expect(textAt(after, followLines(added('a', 'b', 'c'), after, line(1)))).toEqual(['better b']);
	});

	it('keeps a range together', () => {
		const after = added('new', 'a', 'b', 'c', 'd');
		const range = followLines(added('a', 'b', 'c', 'd'), after, { hunk: 0, from: 1, to: 2 });
		expect(textAt(after, range)).toEqual(['b', 'c']);
	});

	it('follows a line into another part of the diff', () => {
		const before = '@@ -10,2 +10,3 @@\n ten\n+picked\n eleven';
		const after = '@@ -1 +1,2 @@\n one\n+early\n@@ -10,2 +11,3 @@\n ten\n+picked\n eleven';
		expect(followLines(before, after, line(1))).toEqual({ hunk: 1, from: 1, to: 1 });
	});

	it('has no place when the file has no diff any more', () => {
		expect(followLines(added('a'), '', line(0))).toBeNull();
	});
});

describe('followLineElement', () => {
	const file = (patch: string) => ({ filename: 'src/a.ts', patch }) as PullFile;
	const right = (line: number) => lineElementId('src/a.ts', { side: 'R', line });
	const left = (line: number) => lineElementId('src/a.ts', { side: 'L', line });

	it('finds the element of a line that moved down', () => {
		const [before, after] = [file(added('a', 'b')), file(added('new', 'a', 'b'))];
		expect(followLineElement(right(2), before, after)).toBe(right(3));
	});

	it('finds a removed line on its own side', () => {
		const before = file('@@ -5,2 +5 @@\n-gone\n kept');
		const after = file('@@ -4,3 +4,2 @@\n early\n-gone\n kept');
		expect(followLineElement(left(5), before, after)).toBe(left(5));
		expect(followLineElement(left(6), before, after)).toBe(right(5));
	});

	it('keeps an element that is not a line of the diff', () => {
		const [before, after] = [file(added('a')), file(added('new', 'a'))];
		expect(followLineElement('thread-1', before, after)).toBe('thread-1');
		expect(followLineElement(right(1), before, file(''))).toBe(right(1));
	});
});
