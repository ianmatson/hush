import { align } from '$lib/shared/align';
import {
	lineElementId,
	parsePatch,
	type DiffLine,
	type LineRange,
	type PullFile
} from '$lib/shared/diff';

const rowsOf = (patch = '') =>
	parsePatch(patch).flatMap(({ lines }, hunk) =>
		lines.map((line, at) => ({ hunk, at, line, text: `${line.kind} ${line.text}` }))
	);

type Row = ReturnType<typeof rowsOf>[number];

function rowFollower(old: Row[], now: Row[]) {
	const kept = align(
		old.map((row) => row.text),
		now.map((row) => row.text)
	);
	return (index: number): Row | undefined => {
		const [oldAbove, newAbove] = kept.findLast(([i]) => i <= index) ?? [0, 0];
		return now[Math.min(newAbove + index - oldAbove, now.length - 1)];
	};
}

function textIn(rows: Row[], { hunk, from, to }: LineRange): string {
	const [first, last] = [Math.min(from, to), Math.max(from, to)];
	return rows
		.filter((row) => row.hunk === hunk && row.at >= first && row.at <= last)
		.map((row) => row.line.text)
		.join('\n');
}

export function followLines(
	before: string,
	after: string,
	picked: LineRange
): { lines: LineRange; changed: boolean } | null {
	const [old, now] = [rowsOf(before), rowsOf(after)];
	const follow = rowFollower(old, now);
	const rowNow = (at: number) =>
		follow(old.findIndex((row) => row.hunk === picked.hunk && row.at === at));
	const start = rowNow(picked.from);
	const end = rowNow(picked.to);
	if (!start || !end) return null;
	const from = start.hunk === end.hunk ? start.at : end.at;
	const lines = { hunk: end.hunk, from, to: end.at };
	return { lines, changed: textIn(old, picked) !== textIn(now, lines) };
}

const elementIdsOf = (path: string, { oldLine, newLine }: DiffLine) => [
	...(newLine === null ? [] : [lineElementId(path, { side: 'R', line: newLine })]),
	...(oldLine === null ? [] : [lineElementId(path, { side: 'L', line: oldLine })])
];

export function followLineElement(id: string, before: PullFile, after: PullFile): string {
	if (before.patch === after.patch) return id;
	const old = rowsOf(before.patch);
	const index = old.findIndex(({ line }) => elementIdsOf(before.filename, line).includes(id));
	if (index < 0) return id;
	const row = rowFollower(old, rowsOf(after.patch))(index);
	return (row && elementIdsOf(after.filename, row.line)[0]) ?? id;
}
