import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SourceSpec } from '../../src/lib/model/types';
import { CallBudget, fetchItems } from '../github';
import { countSources, githubReaders, readSources } from '../workspace/readers';

afterEach(() => vi.unstubAllGlobals());

const spec = (id: string, over: Partial<SourceSpec> = {}): SourceSpec => ({
	id,
	adapter: 'search',
	kind: 'pr',
	query: `is:pr ${id}`,
	...over
});
const board = spec('board', { adapter: 'board', query: 'project:PostHog/7 status:Doing' });

interface Request {
	query: string;
	variables: Record<string, unknown>;
}

function githubAnswers(answer: (request: Request) => unknown) {
	const fetch = vi.fn(async (_url: string, init?: RequestInit) =>
		Response.json(answer(JSON.parse(String(init?.body)) as Request))
	);
	vi.stubGlobal('fetch', fetch);
	return fetch;
}

const pull = (id: string) => ({
	__typename: 'PullRequest',
	id,
	updatedAt: '2026-10-22T10:00:00Z',
	mergeable: 'MERGEABLE'
});
const boardWith = (projectV2: unknown) => ({ data: { repositoryOwner: { projectV2 } } });
const isBoardRequest = ({ query }: Request) => query.includes('projectV2');

describe('readSources', () => {
	it('gives each search and each board its own window', async () => {
		githubAnswers((request) =>
			isBoardRequest(request)
				? boardWith({ items: { totalCount: 1, nodes: [{ content: pull('PR_2') }] } })
				: { data: { s0: { nodes: [pull('PR_1')] } } }
		);
		const reads = await readSources('t', [spec('a'), board], new CallBudget(10));
		expect(reads.get('a')).toMatchObject({ window: { candidates: [{ id: 'PR_1' }] } });
		expect(reads.get('board')).toMatchObject({
			window: { candidates: [{ id: 'PR_2' }], truncated: false }
		});
	});
});

describe('countSources', () => {
	it('adds the counts of searches and boards for each kind', async () => {
		githubAnswers((request) =>
			isBoardRequest(request)
				? boardWith({ items: { totalCount: 4 } })
				: { data: { c0: { issueCount: 2 }, c1: { issueCount: 3 } } }
		);
		const issues = spec('issues', { kind: 'issue', query: 'is:issue' });
		expect(await countSources('t', [[spec('a'), board, issues]])).toEqual([{ pr: 6, issue: 3 }]);
		expect(await countSources('t', [[board]])).toEqual([{ pr: 4, issue: null }]);
	});

	it('counts several choices of a search in one request, and says which one failed', async () => {
		const fetch = githubAnswers(() => ({
			data: { c0: { issueCount: 2 }, c1: null, c2: { issueCount: 0 } },
			errors: [{ message: 'Something went wrong', path: ['c1'] }]
		}));
		expect(await countSources('t', [[spec('a')], [spec('b')], [spec('c')]])).toEqual([
			{ pr: 2, issue: null },
			null,
			{ pr: 0, issue: null }
		]);
		expect(fetch).toHaveBeenCalledOnce();
	});
});

describe('fetchItems', () => {
	it('tells deleted or forbidden items apart from failed reads', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () =>
				Response.json({
					data: {
						nodes: [
							{ id: 'I_1', __typename: 'Issue' },
							null,
							{ id: 'PR_3', __typename: 'PullRequest', labels: null }
						]
					},
					errors: [
						{ message: 'Could not resolve', type: 'NOT_FOUND', path: ['nodes', 1] },
						{ message: 'Labels failed', path: ['nodes', 2, 'labels'] }
					]
				})
			)
		);
		const result = await fetchItems('t', 'ian', ['I_1', 'I_2', 'PR_3']);
		expect(result.read.map((s) => s.id)).toEqual(['I_1']);
		expect(result.inaccessible).toEqual(['I_2']);
		expect(result.failed).toEqual(['PR_3']);
	});

	it('marks every item as failed when GitHub does not answer', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response('busy', { status: 503 }))
		);
		const result = await fetchItems('t', 'ian', ['I_1']);
		expect(result).toMatchObject({ read: [], inaccessible: [], failed: ['I_1'] });
	});
});

describe('call budget', () => {
	it('keeps the deadline of a rate limit', async () => {
		const calls = vi.fn(
			async () => new Response('slow down', { status: 429, headers: { 'Retry-After': '3600' } })
		);
		vi.stubGlobal('fetch', calls);
		const budget = new CallBudget(10);
		const ids = Array.from({ length: 60 }, (_, i) => `I_${i}`);
		const result = await fetchItems('t', 'ian', ids, budget);
		expect(result.failed).toHaveLength(60);
		expect(budget.retryAt).toBeGreaterThan(Date.now());
		expect(calls.mock.calls.length).toBeLessThanOrEqual(10);
	});

	it('bounds retries of a request GitHub keeps timing out', async () => {
		const calls = vi.fn(async () => new Response('bad gateway', { status: 502 }));
		vi.stubGlobal('fetch', calls);
		const ids = Array.from({ length: 40 }, (_, i) => `I_${i}`);
		await fetchItems('t', 'ian', ids, new CallBudget(8));
		expect(calls.mock.calls.length).toBeLessThanOrEqual(8);
	});
});

describe('board sources', () => {
	const readBoard = async (answer: unknown) => {
		githubAnswers(() => answer);
		return (await readSources('t', [board], new CallBudget(10))).get('board');
	};

	it.each([undefined, 'NOT_FOUND', 'FORBIDDEN'])(
		'drops a board that is missing with error type %s at once',
		async (type) => {
			const read = await readBoard({
				...boardWith(null),
				...(type && { errors: [{ type, message: 'Unavailable' }] })
			});
			expect(read).toMatchObject({ outcome: 'gone' });
		}
	);

	it('keeps a board that only failed', async () => {
		expect(
			await readBoard({ ...boardWith(null), errors: [{ message: 'Something went wrong' }] })
		).toEqual({ outcome: 'failed', error: 'Something went wrong' });
	});

	it('leaves out an item that Hush cannot see, and keeps the rest', async () => {
		const read = await readBoard({
			...boardWith({ items: { totalCount: 2, nodes: [null, { content: pull('PR_1') }] } }),
			errors: [
				{
					type: 'FORBIDDEN',
					message: 'Resource protected by organization SAML enforcement.',
					path: ['repositoryOwner', 'projectV2', 'items', 'nodes', 0]
				}
			]
		});
		expect(read).toMatchObject({ outcome: 'ok', window: { candidates: [{ id: 'PR_1' }] } });
	});

	it('takes truncation from the size of the board, not from the rows that Hush can use', async () => {
		const read = await readBoard(
			boardWith({ items: { totalCount: 120, nodes: [{ content: pull('PR_1') }, { content: {} }] } })
		);
		expect(read).toMatchObject({ window: { candidates: [{ id: 'PR_1' }], truncated: true } });
	});
});

describe('githubReaders', () => {
	it('reports no teams when the team request throws, so other work goes on', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => Promise.reject(new Error('timeout')))
		);
		const readers = githubReaders(async () => ({ token: 't', me: 'ian' }));
		expect(await readers.teams(new CallBudget(5))).toBeNull();
	});
});

describe('GraphQL rate limits in a 200 answer', () => {
	it('stops at a RATE_LIMITED error or an empty quota', async () => {
		const reset = Math.floor(Date.now() / 1000) + 600;
		const calls = vi.fn(async () =>
			Response.json(
				{ data: null, errors: [{ type: 'RATE_LIMITED', message: 'API rate limit exceeded' }] },
				{ headers: { 'X-RateLimit-Remaining': '0', 'X-RateLimit-Reset': String(reset) } }
			)
		);
		vi.stubGlobal('fetch', calls);
		const budget = new CallBudget(10);
		await fetchItems(
			't',
			'ian',
			Array.from({ length: 60 }, (_, i) => `I_${i}`),
			budget
		);
		expect(budget.retryAt).toBe(reset * 1000);
	});
});
