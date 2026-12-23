import { Hono } from 'hono';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppEnv } from '../app';
import type { Env, UserRow } from '../db';

vi.mock('../db', () => ({ userToken: vi.fn(async () => 'test-token') }));
const { default: diff } = await import('../routes/diff');

afterEach(() => vi.unstubAllGlobals());

const executionCtx = {
	waitUntil: () => {},
	passThroughOnException: () => {},
	props: {}
} as unknown as ExecutionContext;

function harness() {
	const recheck = vi.fn(async () => ({ ok: true }));
	const env = {
		WORKSPACE: { idFromName: () => 'test', get: () => ({ recheck }) }
	} as unknown as Env;
	const app = new Hono<AppEnv>();
	app.use('*', async (c, next) => {
		c.set('user', { id: 1 } as UserRow);
		await next();
	});
	app.route('/', diff);
	return { app, env, recheck };
}

const SHOWN_COMMIT = 'a'.repeat(40);
const NEWER_COMMIT = 'b'.repeat(40);

const lineComment = {
	repo: 'sandbox/web',
	number: 7,
	pullRequestId: 'PR_1',
	commitOid: SHOWN_COMMIT,
	path: 'app.ts',
	body: 'Review',
	line: 1,
	side: 'RIGHT',
	startLine: null,
	startSide: null,
	single: false
};

const writes = [
	['threads/reply', { threadId: 'PRRT_1', body: 'Reply' }],
	['threads/resolve', { threadId: 'PRRT_1', resolved: true }],
	['review/submit', { reviewId: 'PRR_1', event: 'APPROVE', body: '' }],
	['review/discard', { reviewId: 'PRR_1' }],
	['comment/edit', { commentId: 'PRRC_1', body: 'Edited' }],
	['comment/edit', { commentId: 'PRRC_1', body: null }],
	['comment', lineComment]
] as const;

describe('a comment on a line', () => {
	async function commentWhileBranchIsAt(headRefOid: string | null, single: boolean) {
		const node = headRefOid && {
			number: 7,
			headRefOid,
			repository: { nameWithOwner: 'sandbox/web' }
		};
		const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
			String(init?.body).startsWith('{"query":"query')
				? Response.json({ data: { node } })
				: Response.json({ data: {} })
		);
		vi.stubGlobal('fetch', fetchMock);
		const { app, env } = harness();
		const response = await app.request(
			'/api/diff/comment',
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ ...lineComment, single })
			},
			env,
			executionCtx
		);
		return { response, writesSent: fetchMock.mock.calls.length - 1 };
	}

	it.each([true, false])(
		'is written while the branch is at the commit that you see (single: %s)',
		async (single) => {
			const { response, writesSent } = await commentWhileBranchIsAt(SHOWN_COMMIT, single);
			expect(response.status).toBe(200);
			expect(writesSent).toBe(1);
		}
	);

	it.each([true, false])(
		'is not written when the branch has new commits (single: %s)',
		async (single) => {
			const { response, writesSent } = await commentWhileBranchIsAt(NEWER_COMMIT, single);
			expect(response.status).toBe(409);
			expect(await response.json()).toEqual({
				error: 'The branch has new commits. Look at them, then comment again.'
			});
			expect(writesSent).toBe(0);
		}
	);

	it('is not written when GitHub does not say which commit the branch is at', async () => {
		const { response, writesSent } = await commentWhileBranchIsAt(null, false);
		expect(response.status).toBe(502);
		expect(writesSent).toBe(0);
	});
});

describe('subject reconciliation after diff writes', () => {
	it.each(['missing', 'non-json', 'network'])(
		'allows writes after a %s parent lookup failure',
		async (failure) => {
			const fetchMock = vi
				.fn()
				.mockImplementationOnce(async () => {
					if (failure === 'network') throw new Error('Network failed');
					return failure === 'non-json'
						? new Response('unavailable')
						: Response.json({ data: { node: null } });
				})
				.mockResolvedValueOnce(Response.json({ data: {} }));
			vi.stubGlobal('fetch', fetchMock);
			const { app, env, recheck } = harness();
			const response = await app.request(
				'/api/diff/review/submit',
				{
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify(writes[2][1])
				},
				env,
				executionCtx
			);
			expect(response.status).toBe(200);
			expect(fetchMock).toHaveBeenCalledTimes(2);
			expect(recheck).not.toHaveBeenCalled();
		}
	);
	it.each(writes)('refreshes the parent after %s succeeds', async (path, payload) => {
		const requests: string[] = [];
		vi.stubGlobal(
			'fetch',
			vi.fn(async (_url: string, init?: RequestInit) => {
				const { query } = JSON.parse(String(init?.body));
				requests.push(query);
				return query.startsWith('query')
					? Response.json({
							data: {
								node: {
									pullRequest: {
										number: 7,
										headRefOid: SHOWN_COMMIT,
										repository: { nameWithOwner: 'sandbox/web' }
									}
								}
							}
						})
					: Response.json({ data: {} });
			})
		);
		const { app, env, recheck } = harness();
		const response = await app.request(
			'/api/diff/' + path,
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload)
			},
			env,
			executionCtx
		);
		expect(response.status).toBe(200);
		expect(requests.map((query) => query.startsWith('query'))).toEqual([true, false]);
		expect(recheck).toHaveBeenCalledWith('sandbox/web', 7);
	});

	it('answers without waiting for the refresh to finish', async () => {
		vi.stubGlobal(
			'fetch',
			vi
				.fn()
				.mockResolvedValueOnce(
					Response.json({
						data: {
							node: { pullRequest: { number: 7, repository: { nameWithOwner: 'sandbox/web' } } }
						}
					})
				)
				.mockResolvedValueOnce(Response.json({ data: {} }))
		);
		const { app, env, recheck } = harness();
		recheck.mockReturnValue(new Promise<{ ok: boolean }>(() => {}));
		const waitUntil = vi.fn();
		const response = await app.request(
			'/api/diff/review/submit',
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(writes[2][1])
			},
			env,
			{ ...executionCtx, waitUntil }
		);
		expect(response.status).toBe(200);
		expect(waitUntil).toHaveBeenCalledWith(expect.any(Promise));
	});

	it.each([
		['refuses it', async () => Response.json({ errors: [{ message: 'Refused' }] }), 422, 'Refused'],
		[
			'fails',
			async () => new Response('Bad gateway', { status: 502 }),
			502,
			'GitHub returned 502.'
		],
		[
			'does not answer',
			async () => {
				throw new Error('Network failed');
			},
			502,
			'GitHub did not answer.'
		]
	])(
		'does not refresh or retry a mutation when GitHub %s',
		async (_, mutationAnswer, status, error) => {
			vi.stubGlobal(
				'fetch',
				vi
					.fn()
					.mockResolvedValueOnce(
						Response.json({
							data: {
								node: { pullRequest: { number: 7, repository: { nameWithOwner: 'sandbox/web' } } }
							}
						})
					)
					.mockImplementationOnce(mutationAnswer)
			);
			const { app, env, recheck } = harness();
			const response = await app.request(
				'/api/diff/review/submit',
				{
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify(writes[2][1])
				},
				env,
				executionCtx
			);
			expect(response.status).toBe(status);
			expect(await response.json()).toEqual({ error });
			expect(recheck).not.toHaveBeenCalled();
		}
	);
});
