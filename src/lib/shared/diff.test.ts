import { describe, expect, it } from 'vitest';
import {
	buildFileTree,
	fileLinesOf,
	hiddenInGap,
	hunkGaps,
	revealedGapLines,
	commentTarget,
	fileAnchor,
	hunkSides,
	languageForPath,
	lineElementId,
	filesInTreeOrder,
	foldedByDefault,
	isGeneratedFile,
	parsePatch,
	placeThreads,
	pullFilePageCount,
	rangeSinceReview,
	selectedNewText,
	sharesSideWithEnds,
	splitPath,
	splitRows,
	suggestedChange,
	suggestionBlock,
	suggestionIn,
	threadExcerpt,
	threadsByPath,
	withComment,
	withoutComment,
	type FileTreeNode,
	type PullCommit,
	type PullFile,
	type ReviewThread,
	type ThreadComment
} from './diff';

const file = (overrides: Partial<PullFile>): PullFile => ({
	sha: 'abc',
	filename: 'src/app.ts',
	status: 'modified',
	additions: 1,
	deletions: 1,
	changes: 2,
	blob_url: null,
	...overrides
});

const thread = (overrides: Partial<ReviewThread>): ReviewThread => ({
	id: overrides.id ?? 't',
	reviewId: null,
	path: 'a.ts',
	line: 2,
	startLine: null,
	side: 'RIGHT',
	outdated: false,
	resolved: false,
	fileLevel: false,
	canReply: true,
	canResolve: true,
	canUnresolve: false,
	excerpt: [],
	comments: [],
	totalComments: 0,
	...overrides
});

describe('the comments of a thread', () => {
	const comment = (id: string, body = 'Hello'): ThreadComment => ({
		id,
		body,
		author: { login: 'ada', avatar: null },
		html: `<p>${body}</p>`,
		at: '2026-12-01T10:00:00Z',
		url: `https://github.com/acme/web/pull/7#discussion_r${id}`,
		pending: false,
		canEdit: true,
		canDelete: true
	});
	const two = thread({ comments: [comment('1'), comment('2')], totalComments: 2 });

	it('get a new one at the end, and count it', () => {
		const shown = withComment(two, comment('3'));
		expect(shown.comments.map((c) => c.id)).toEqual(['1', '2', '3']);
		expect(shown.totalComments).toBe(3);
	});

	it('keep the place of an edited one', () => {
		const shown = withComment(two, comment('1', 'Edited'));
		expect(shown.comments.map((c) => c.body)).toEqual(['Edited', 'Hello']);
		expect(shown.totalComments).toBe(2);
	});

	it('lose a deleted one once', () => {
		const shown = withoutComment(two, '1');
		expect(shown.comments.map((c) => c.id)).toEqual(['2']);
		expect(shown.totalComments).toBe(1);
		expect(withoutComment(shown, '1')).toEqual(shown);
	});
});

describe('parsePatch', () => {
	it('numbers context, added, and deleted lines on each side', () => {
		const [hunk] = parsePatch(
			['@@ -10,4 +10,5 @@ function main() {', ' a', '-b', '+B', '+C', ' d', ' e'].join('\n')
		);
		expect(hunk).toMatchObject({
			oldStart: 10,
			oldLines: 4,
			newStart: 10,
			newLines: 5,
			section: 'function main() {'
		});
		expect(hunk.lines).toEqual([
			{ kind: 'context', text: 'a', oldLine: 10, newLine: 10 },
			{ kind: 'del', text: 'b', oldLine: 11, newLine: null },
			{ kind: 'add', text: 'B', oldLine: null, newLine: 11 },
			{ kind: 'add', text: 'C', oldLine: null, newLine: 12 },
			{ kind: 'context', text: 'd', oldLine: 12, newLine: 13 },
			{ kind: 'context', text: 'e', oldLine: 13, newLine: 14 }
		]);
	});

	it('reads several hunks, one-line counts, and the no-newline note', () => {
		const hunks = parsePatch(
			[
				'@@ -1 +1 @@',
				'-old',
				'\\ No newline at end of file',
				'+new',
				'@@ -20,0 +21,2 @@',
				'+x',
				'+y',
				''
			].join('\n')
		);
		expect(hunks).toHaveLength(2);
		expect(hunks[0]).toMatchObject({ oldStart: 1, oldLines: 1, newStart: 1, newLines: 1 });
		expect(hunks[0].lines[1]).toEqual({
			kind: 'note',
			text: 'No newline at end of file',
			oldLine: null,
			newLine: null
		});
		expect(hunks[1].lines.map((l) => l.newLine)).toEqual([21, 22]);
	});

	it('keeps empty context lines and ignores text before the first hunk', () => {
		const [hunk] = parsePatch(['junk', '@@ -1,3 +1,3 @@', ' a', '', ' c'].join('\n'));
		expect(hunk.lines.map((l) => [l.kind, l.text, l.oldLine])).toEqual([
			['context', 'a', 1],
			['context', '', 2],
			['context', 'c', 3]
		]);
	});

	it('gives nothing for an empty patch', () => {
		expect(parsePatch('')).toEqual([]);
	});
});

describe('folding', () => {
	it('folds lock files, minified files, deleted files, and large diffs', () => {
		expect(isGeneratedFile('pnpm-lock.yaml')).toBe(true);
		expect(isGeneratedFile('web/dist/app.min.js')).toBe(true);
		expect(isGeneratedFile('src/lock.ts')).toBe(false);
		expect(foldedByDefault(file({ filename: 'a/package-lock.json' }), false)).toBe('generated');
		expect(foldedByDefault(file({ status: 'removed' }), false)).toBe('deleted');
		expect(foldedByDefault(file({ changes: 401 }), false)).toBe('large');
		expect(foldedByDefault(file({ changes: 400 }), false)).toBe(null);
	});

	it('folds the only file of a pull request only when it is generated', () => {
		expect(foldedByDefault(file({ status: 'removed' }), true)).toBe(null);
		expect(foldedByDefault(file({ changes: 401 }), true)).toBe(null);
		expect(foldedByDefault(file({ filename: 'pnpm-lock.yaml' }), true)).toBe('generated');
	});
});

describe('pages and paths', () => {
	it('asks for one page per 100 files, from 1 up to GitHub’s 30', () => {
		expect(pullFilePageCount(0)).toBe(1);
		expect(pullFilePageCount(100)).toBe(1);
		expect(pullFilePageCount(101)).toBe(2);
		expect(pullFilePageCount(5000)).toBe(30);
	});

	it('splits a path into its folder and name', () => {
		expect(splitPath('src/lib/a.ts')).toEqual({ directory: 'src/lib/', name: 'a.ts' });
		expect(splitPath('README.md')).toEqual({ directory: '', name: 'README.md' });
	});

	it('makes an anchor that is safe in a URL fragment and differs per path', () => {
		expect(fileAnchor('src/a b.ts')).toMatch(/^file-[A-Za-z0-9._~-]+$/);
		expect(fileAnchor('src/a.ts')).not.toBe(fileAnchor('src/b.ts'));
	});

	it('makes a line anchor from the file anchor, the side, and the line number', () => {
		expect(lineElementId('src/a.ts', { side: 'R', line: 12 })).toBe(
			`${fileAnchor('src/a.ts')}-R12`
		);
		expect(lineElementId('src/a.ts', { side: 'L', line: 3 })).toBe(`${fileAnchor('src/a.ts')}-L3`);
	});
});

describe('buildFileTree', () => {
	const names = (nodes: FileTreeNode[]): unknown[] =>
		nodes.map((n) => (n.kind === 'file' ? n.name : { [n.name]: names(n.children) }));

	it('nests files in folders, folders first, and merges single-folder chains', () => {
		const tree = buildFileTree(
			[
				'.github/workflows/deploy.yml',
				'package.json',
				'src/components/guides/Action.tsx',
				'src/components/guides/figures.tsx',
				'src/constants/guides.ts',
				'README.md'
			].map((filename) => file({ filename }))
		);
		expect(names(tree)).toEqual([
			{ '.github/workflows': ['deploy.yml'] },
			{
				src: [{ 'components/guides': ['Action.tsx', 'figures.tsx'] }, { constants: ['guides.ts'] }]
			},
			'package.json',
			'README.md'
		]);
		const merged = tree[1].kind === 'folder' ? tree[1].children[0] : null;
		expect(merged).toMatchObject({ kind: 'folder', path: 'src/components/guides' });
	});

	it('lists the files in tree order', () => {
		const tree = buildFileTree(
			['z.ts', 'a/b.ts', 'a/a.ts', 'm.ts'].map((filename) => file({ filename }))
		);
		expect(filesInTreeOrder(tree).map((f) => f.filename)).toEqual([
			'a/a.ts',
			'a/b.ts',
			'm.ts',
			'z.ts'
		]);
	});
});

describe('rangeSinceReview', () => {
	const commit = (oid: string, merge = false): PullCommit => ({
		oid,
		headline: oid,
		merge,
		at: '2026-10-08T00:00:00Z'
	});

	it('combines the new commits when none of them is a merge', () => {
		expect(rangeSinceReview([commit('a'), commit('b'), commit('c')], 'a')).toEqual({
			kind: 'combined',
			commits: [commit('b'), commit('c')]
		});
	});

	it('shows the new commits one at a time, without merges, after a merge of the base', () => {
		expect(rangeSinceReview([commit('a'), commit('m', true), commit('c')], 'a')).toEqual({
			kind: 'by-commit',
			commits: [commit('c')]
		});
	});

	it('says when the reviewed commit is gone, and when nothing is new', () => {
		expect(rangeSinceReview([commit('b')], 'a')).toEqual({ kind: 'reviewed-commit-missing' });
		expect(rangeSinceReview([commit('a')], 'a')).toEqual({ kind: 'all' });
	});
});

describe('languageForPath', () => {
	it('finds the language by extension or file name, and gives null otherwise', () => {
		expect(languageForPath('src/app.ts')).toBe('typescript');
		expect(languageForPath('src/App.TSX')).toBe('tsx');
		expect(languageForPath('docs/page.mdx')).toBe('mdx');
		expect(languageForPath('Dockerfile')).toBe('dockerfile');
		expect(languageForPath('deploy/Dockerfile.prod')).toBe('dockerfile');
		expect(languageForPath('.env')).toBe(null);
		expect(languageForPath('LICENSE')).toBe(null);
		expect(languageForPath('data.unknown')).toBe(null);
	});
});

describe('hunkSides', () => {
	it('puts context on both sides, deletions on the old side, and additions on the new side', () => {
		const [hunk] = parsePatch(['@@ -1,3 +1,3 @@', ' a', '-b', '+B', ' c'].join('\n'));
		expect(hunkSides(hunk)).toEqual({
			oldText: 'a\nb\nc',
			newText: 'a\nB\nc',
			sideLine: [
				{ side: 'new', index: 0 },
				{ side: 'old', index: 1 },
				{ side: 'new', index: 1 },
				{ side: 'new', index: 2 }
			]
		});
	});
});

describe('splitRows', () => {
	it('pairs deletions with the additions after them, and keeps context on both sides', () => {
		const [hunk] = parsePatch(['@@ -1,4 +1,4 @@', ' a', '-b', '-c', '+B', ' d', '+e'].join('\n'));
		const at = (side: { at: number } | null) => side?.at ?? null;
		expect(splitRows(hunk).map((r) => [at(r.left), at(r.right)])).toEqual([
			[0, 0],
			[1, 3],
			[2, null],
			[4, 4],
			[null, 5]
		]);
	});
});

describe('placeThreads', () => {
	const hunks = parsePatch(['@@ -1,3 +1,3 @@', ' a', '-b', '+B', ' c'].join('\n'));

	it('puts a thread under its line, on the new or the old side', () => {
		const placed = placeThreads(
			[thread({ id: 'new', line: 2 }), thread({ id: 'old', side: 'LEFT', line: 2 })],
			hunks
		);
		expect(placed.atLine.get('RIGHT:2')?.map((t) => t.id)).toEqual(['new']);
		expect(placed.atLine.get('LEFT:2')?.map((t) => t.id)).toEqual(['old']);
		expect(placed.atTop).toEqual([]);
	});

	it('puts outdated, file-level, and out-of-diff threads at the top of the file', () => {
		const placed = placeThreads(
			[
				thread({ id: 'outdated', outdated: true, line: null }),
				thread({ id: 'file', fileLevel: true, line: null }),
				thread({ id: 'far', line: 90 })
			],
			hunks
		);
		expect(placed.atTop.map((t) => t.id)).toEqual(['outdated', 'file', 'far']);
		expect(placed.atLine.size).toBe(0);
	});

	it('groups threads by file', () => {
		const byPath = threadsByPath([thread({ id: '1' }), thread({ id: '2', path: 'b.ts' })]);
		expect([...byPath.keys()]).toEqual(['a.ts', 'b.ts']);
	});
});

describe('threadExcerpt', () => {
	const added = (count: number) =>
		[`@@ -0,0 +1,${count} @@`, ...Array.from({ length: count }, (_, i) => `+line ${i + 1}`)].join(
			'\n'
		);
	const newLines = (lines: { newLine: number | null }[]) => lines.map((l) => l.newLine);

	it('shows the last four lines of the hunk for a comment on one line, as GitHub does', () => {
		expect(newLines(threadExcerpt(added(6), null))).toEqual([3, 4, 5, 6]);
		expect(newLines(threadExcerpt(added(2), null))).toEqual([1, 2]);
	});

	it('shows all the commented lines of a range', () => {
		expect(newLines(threadExcerpt(added(6), { side: 'RIGHT', line: 2 }))).toEqual([2, 3, 4, 5, 6]);
	});

	it('starts a range on a deleted line when it starts on the old side', () => {
		const hunk = ['@@ -10,4 +10,3 @@', ' a', '-b', '-c', '+C', ' d'].join('\n');
		expect(threadExcerpt(hunk, { side: 'LEFT', line: 11 }).map((l) => l.text)).toEqual([
			'b',
			'c',
			'C',
			'd'
		]);
	});

	it('shows four lines when the start of the range is not in the hunk', () => {
		expect(newLines(threadExcerpt(added(6), { side: 'RIGHT', line: 40 }))).toEqual([3, 4, 5, 6]);
	});

	it('shows four lines for a range of one line, like a comment on one line', () => {
		expect(newLines(threadExcerpt(added(6), { side: 'RIGHT', line: 6 }))).toEqual([3, 4, 5, 6]);
	});

	it('shows at most the last 20 lines of a long range', () => {
		const lines = newLines(threadExcerpt(added(30), { side: 'RIGHT', line: 1 }));
		expect(lines).toHaveLength(20);
		expect([lines[0], lines.at(-1)]).toEqual([11, 30]);
	});

	it('leaves out the no-newline note, and gives nothing for an empty hunk', () => {
		const hunk = ['@@ -1 +1,2 @@', '-a', '\\ No newline at end of file', '+a', '+b'].join('\n');
		expect(threadExcerpt(hunk, null).map((l) => l.kind)).toEqual(['del', 'add', 'add']);
		expect(threadExcerpt('', null)).toEqual([]);
	});
});

describe('commentTarget', () => {
	const [hunk] = parsePatch(
		['@@ -10,4 +10,4 @@', ' a', '-b', '+B', ' c', '\\ No newline at end of file'].join('\n')
	);

	it('targets one line on the side that it is on', () => {
		expect(commentTarget('f.ts', hunk, 0, 0)).toEqual({
			path: 'f.ts',
			side: 'RIGHT',
			line: 10,
			startSide: null,
			startLine: null
		});
		expect(commentTarget('f.ts', hunk, 1, 1)).toMatchObject({ side: 'LEFT', line: 11 });
	});

	it('targets a range in either drag direction, also across sides', () => {
		const range = { path: 'f.ts', side: 'RIGHT', line: 12, startSide: 'LEFT', startLine: 11 };
		expect(commentTarget('f.ts', hunk, 1, 3)).toEqual(range);
		expect(commentTarget('f.ts', hunk, 3, 1)).toEqual(range);
	});

	it('refuses the no-newline note', () => {
		expect(commentTarget('f.ts', hunk, 4, 4)).toBe(null);
	});
});

describe('suggestions', () => {
	const [hunk] = parsePatch(['@@ -1,3 +1,3 @@', ' a', '-b', '+B', ' c'].join('\n'));

	it('takes the new text of a range that starts and ends on new lines', () => {
		expect(selectedNewText(hunk, 2, 3)).toBe('B\nc');
		expect(selectedNewText(hunk, 3, 0)).toBe('a\nB\nc');
		expect(selectedNewText(hunk, 1, 1)).toBe(null);
		expect(selectedNewText(hunk, 1, 2)).toBe(null);
		expect(selectedNewText(hunk, 0, 1)).toBe(null);
	});

	it('marks only the sides that a range starts or ends on in the split view', () => {
		const marked = (from: number, to: number) =>
			hunk.lines
				.filter((line) => sharesSideWithEnds(hunk, { hunk: 0, from, to }, line))
				.map((line) => line.text);
		expect(marked(0, 2)).toEqual(['a', 'B', 'c']);
		expect(marked(2, 0)).toEqual(['a', 'B', 'c']);
		expect(marked(1, 1)).toEqual(['a', 'b', 'c']);
		expect(marked(1, 2)).toEqual(['a', 'b', 'B', 'c']);
	});

	it('builds and reads a suggestion block', () => {
		const body = `Try this:\n\n${suggestionBlock('B\nc')}\n`;
		expect(suggestionIn(body)).toEqual(['B', 'c']);
		expect(suggestionIn('No block')).toBe(null);
	});

	it('ends a suggestion only at a fence that starts a line', () => {
		expect(suggestionIn(suggestionBlock("const fence = '```';\nnext"))).toEqual([
			"const fence = '```';",
			'next'
		]);
	});

	it('tells an empty line from no lines, as GitHub does', () => {
		expect(suggestionIn('```suggestion\n\n```')).toEqual(['']);
		expect(suggestionIn('```suggestion\n```')).toEqual([]);
	});

	it('shows the change of a suggestion as deleted and added lines', () => {
		expect(suggestedChange('a\nb', ['B'], 7)).toEqual([
			{ kind: 'del', text: 'a', oldLine: 7, newLine: null },
			{ kind: 'del', text: 'b', oldLine: 8, newLine: null },
			{ kind: 'add', text: 'B', oldLine: null, newLine: 7 }
		]);
	});
});

describe('hidden lines around hunks', () => {
	const hunks = parsePatch(
		['@@ -10,3 +10,4 @@', ' a', '+b', ' c', ' d', '@@ -40,2 +41,1 @@', '-e', ' f'].join('\n')
	);

	it('finds the unchanged lines before, between, and after the hunks', () => {
		expect(hunkGaps(hunks, 50)).toEqual([
			{ newStart: 1, oldStart: 1, count: 9 },
			{ newStart: 14, oldStart: 13, count: 27 },
			{ newStart: 42, oldStart: 42, count: 9 }
		]);
	});

	it('does not know the lines after the last hunk until the file length is known', () => {
		expect(hunkGaps(hunks, null).at(-1)?.count).toBeNull();
		expect(hiddenInGap(hunkGaps(hunks, null)[2], undefined)).toBeNull();
	});

	it('has no hidden lines around a hunk that adds a whole file', () => {
		const added = parsePatch(['@@ -0,0 +1,2 @@', '+a', '+b'].join('\n'));
		expect(hunkGaps(added, 2).map((gap) => gap.count)).toEqual([0, 0]);
	});

	it('counts from the line after an insertion point for a hunk with no lines on one side', () => {
		const onlyDeleted = parsePatch(['@@ -5,2 +4,0 @@', '-a', '-b'].join('\n'));
		expect(hunkGaps(onlyDeleted, 10)).toEqual([
			{ newStart: 1, oldStart: 1, count: 4 },
			{ newStart: 5, oldStart: 7, count: 6 }
		]);
	});

	it('reveals lines from both ends of a gap with their numbers on both sides', () => {
		const fileLines = Array.from({ length: 50 }, (_, i) => `line ${i + 1}`);
		const gap = hunkGaps(hunks, 50)[1];
		const { top, bottom } = revealedGapLines(gap, { fromTop: 2, fromBottom: 1 }, fileLines);
		expect(top).toEqual([
			{ kind: 'context', text: 'line 14', oldLine: 13, newLine: 14 },
			{ kind: 'context', text: 'line 15', oldLine: 14, newLine: 15 }
		]);
		expect(bottom).toEqual([{ kind: 'context', text: 'line 40', oldLine: 39, newLine: 40 }]);
		expect(hiddenInGap(gap, { fromTop: 2, fromBottom: 1 })).toBe(24);
	});

	it('never shows a line twice when both ends reveal more than the gap holds', () => {
		const fileLines = Array.from({ length: 50 }, (_, i) => `line ${i + 1}`);
		const gap = hunkGaps(hunks, 50)[0];
		const { top, bottom } = revealedGapLines(gap, { fromTop: 20, fromBottom: 20 }, fileLines);
		expect([...top, ...bottom].map((line) => line.newLine)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
		expect(hiddenInGap(gap, { fromTop: 20, fromBottom: 20 })).toBe(0);
	});

	it('splits file text into lines without a last empty line or carriage returns', () => {
		expect(fileLinesOf('a\r\nb\n')).toEqual(['a', 'b']);
		expect(fileLinesOf('a\n\nb')).toEqual(['a', '', 'b']);
	});
});
