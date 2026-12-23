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

export function followLines(
	before: string,
	after: string,
	{ hunk, from, to }: LineRange
): LineRange | null {
	const old = rowsOf(before);
	const follow = rowFollower(old, rowsOf(after));
	const rowNow = (at: number) => follow(old.findIndex((row) => row.hunk === hunk && row.at === at));
	const start = rowNow(from);
	const end = rowNow(to);
	if (!start || !end) return null;
	return { hunk: end.hunk, from: start.hunk === end.hunk ? start.at : end.at, to: end.at };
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
