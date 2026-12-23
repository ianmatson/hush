import { afterEach, describe, expect, it, vi } from 'vitest';
import { NO_STACK } from '../../src/lib/shared/stack-merge';
import { mergeStackThrough, readStack, type PrRefs } from '../stacks';

type Reply = { status?: number; body: unknown };

const THIS_REPO = { id: 1 };
const A_FORK = { id: 2 };
const openPr = (number: number, ref: string, repo = THIS_REPO) => ({
	number,
	head: { ref, repo },
	base: { repo: THIS_REPO }
});

function gitHub(route: (url: string, init: RequestInit) => Reply) {
	const calls: { url: string; init: RequestInit }[] = [];
	vi.stubGlobal(
		'fetch',
		vi.fn(async (url: string, init: RequestInit) => {
			calls.push({ url, init });
			const { status = 200, body } = route(url, init);
			return new Response(JSON.stringify(body), { status });
		})
	);
	return calls;
}

const baseIn = (url: string) => new URL(url).searchParams.get('base') ?? '';

function branches(prsOn: Record<string, ReturnType<typeof openPr>[]>) {
	return gitHub((url) => ({ body: url.includes('/stacks') ? [] : (prsOn[baseIn(url)] ?? []) }));
}

const bottom: PrRefs = {
	head: 'forum-frontend',
	base: 'master',
	defaultBranch: 'master',
	fromFork: false
};

const stackOf = (repo: string, refs: PrRefs | null = bottom) =>
	readStack('t', repo, 20508, Promise.resolve(refs));

afterEach(() => vi.unstubAllGlobals());

describe('readStack', () => {
	it('walks the open PRs built on a branch-only stack', async () => {
		branches({
			'forum-frontend': [openPr(20765, 'forum-cutover')],
			'forum-cutover': [openPr(20800, 'forum-polish')]
		});
		expect(await stackOf('PostHog/posthog.com')).toEqual({
			gitHubStacksEnabled: true,
			baseOnGitHub: null,
			openPrsBelowOnGitHub: [],
			mergesIntoDefaultBranch: true,
			openPrsAboveNearestFirst: [20765, 20800],
			branchesAbove: false
		});
	});

	it('does not count the PRs on a branch of the same name when the PR comes from a fork', async () => {
		const calls = branches({ main: [openPr(1, 'a'), openPr(2, 'b')] });
		const s = await stackOf('vitejs/vite', { ...bottom, head: 'main', fromFork: true });
		expect(s.openPrsAboveNearestFirst).toEqual([]);
		expect(calls.map((call) => call.url)).toEqual([expect.stringContaining('/stacks')]);
	});

	it('ends at a PR from a fork: nothing in this repository is built on it', async () => {
		branches({
			'forum-frontend': [openPr(20765, 'main', A_FORK)],
			main: [openPr(1, 'a')]
		});
		expect((await stackOf('PostHog/posthog.com')).openPrsAboveNearestFirst).toEqual([20765]);
	});

	it('has no stack for an issue or a closed PR', async () => {
		branches({});
		expect(await stackOf('acme/web', null)).toEqual(NO_STACK);
	});

	it('reads the members of a stack on GitHub', async () => {
		const member = (number: number, state = 'open') => ({ number, state, merged_at: null });
		gitHub((url) =>
			url.includes('/stacks')
				? {
						body: [
							{
								base: { ref: 'master' },
								pull_requests: [member(1, 'closed'), member(2), member(20508), member(4)]
							}
						]
					}
				: { body: [] }
		);
		const s = await stackOf('acme/web', { ...bottom, base: 'below' });
		expect(s.baseOnGitHub).toBe('master');
		expect(s.openPrsBelowOnGitHub).toEqual([2]);
		expect(s.openPrsAboveNearestFirst).toEqual([4]);
		expect(s.mergesIntoDefaultBranch).toBe(false);
	});

	it('stops at a branch with two PRs on it, and knows when stacks are off', async () => {
		gitHub((url) =>
			url.includes('/stacks')
				? { status: 404, body: { message: 'Not Found' } }
				: { body: [openPr(2, 'a'), openPr(3, 'b')] }
		);
		const s = await stackOf('acme/web');
		expect(s.gitHubStacksEnabled).toBe(false);
		expect(s.openPrsAboveNearestFirst).toEqual([2, 3]);
		expect(s.branchesAbove).toBe(true);
	});
});

describe('mergeStackThrough', () => {
	const pr = { number: 1, headOid: 'a'.repeat(40) };

	it('merges only the commit that you saw', async () => {
		const calls = gitHub(() => ({ body: { status: 'merged' } }));
		await mergeStackThrough('t', 'acme/web', pr, 'SQUASH');
		expect(JSON.parse(String(calls[0].init.body))).toMatchObject({
			sha: pr.headOid,
			merge_method: 'squash'
		});
	});

	it('does not call a place in the merge queue a merge', async () => {
		gitHub(() => ({ body: { status: 'enqueued' } }));
		expect(await mergeStackThrough('t', 'acme/web', pr, 'SQUASH')).toEqual({ stillMerging: true });
	});

	it('waits for the merge GitHub runs in the background', async () => {
		vi.useFakeTimers();
		let polls = 0;
		gitHub((url) => {
			if (!url.includes('/merge-async/'))
				return { status: 202, body: { status: 'pending', details: { uuid: 'u1' } } };
			polls++;
			return {
				body:
					polls < 2
						? { status: 'pending' }
						: { status: 'failed', details: { message: 'Conflicts.' } }
			};
		});
		const result = mergeStackThrough('t', 'acme/web', pr, 'SQUASH');
		await vi.runAllTimersAsync();
		expect(await result).toEqual({ error: 'Conflicts.', status: 422 });
		vi.useRealTimers();
	});

	it('says the merge is still running when GitHub has not finished it', async () => {
		vi.useFakeTimers();
		gitHub((url) =>
			url.includes('/merge-async/')
				? { body: { status: 'pending' } }
				: { status: 202, body: { status: 'pending', details: { uuid: 'u1' } } }
		);
		const result = mergeStackThrough('t', 'acme/web', pr, 'SQUASH');
		await vi.runAllTimersAsync();
		expect(await result).toEqual({ stillMerging: true });
		vi.useRealTimers();
	});

	it('reports the merge done once GitHub finished it', async () => {
		vi.useFakeTimers();
		gitHub((url) =>
			url.includes('/merge-async/')
				? { body: { status: 'merged' } }
				: { status: 202, body: { status: 'pending', details: { uuid: 'u1' } } }
		);
		const result = mergeStackThrough('t', 'acme/web', pr, 'SQUASH');
		await vi.runAllTimersAsync();
		expect(await result).toEqual({ stillMerging: false });
		vi.useRealTimers();
	});
});
