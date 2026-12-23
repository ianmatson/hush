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

function send(path: string, payload: object, { app, env } = harness(), ctx = executionCtx) {
	return app.request(
		`/api/diff/${path}`,
		{
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(payload)
		},
		env,
		ctx
	);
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

const ITEM = { repo: 'sandbox/web', number: 7 };

const writes = [
	['threads/reply', { threadId: 'PRRT_1', body: 'Reply' }],
	['threads/resolve', { threadId: 'PRRT_1', resolved: true }],
	['review/submit', { reviewId: 'PRR_1', event: 'APPROVE', body: '' }],
	['review/discard', { reviewId: 'PRR_1' }],
	['comment/edit', { commentId: 'PRRC_1', body: 'Edited' }],
	['comment/delete', { commentId: 'PRRC_1' }]
] as const;
const [, , [, submittedReview]] = writes;

const SAVED_COMMENT = {
	id: 'PRRC_1',
	author: { login: 'ada', avatarUrl: 'https://avatars.githubusercontent.com/u/1' },
	bodyHTML: '<p>Reply</p>',
	body: 'Reply',
	createdAt: '2026-12-01T10:00:00Z',
	url: 'https://github.com/sandbox/web/pull/7#discussion_r1',
	state: 'SUBMITTED',
	viewerCanUpdate: true,
	viewerCanDelete: true
};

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
		const server = harness();
		const response = await send('comment', { ...lineComment, single }, server);
		return {
			response,
			writesSent: fetchMock.mock.calls.length - 1,
			rechecked: server.recheck.mock.calls
		};
	}

	it.each([true, false])(
		'is written while the branch is at the commit that you see (single: %s)',
		async (single) => {
			const { response, writesSent, rechecked } = await commentWhileBranchIsAt(
				SHOWN_COMMIT,
				single
			);
			expect(response.status).toBe(200);
			expect(writesSent).toBe(1);
			expect(rechecked).toEqual([['sandbox/web', 7]]);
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

describe('a review action', () => {
	it.each(writes)(
		'%s is one request to GitHub, then Hush reads the item',
		async (path, payload) => {
			const fetchMock = vi.fn(async () => Response.json({ data: {} }));
			vi.stubGlobal('fetch', fetchMock);
			const server = harness();
			const response = await send(path, { ...ITEM, ...payload }, server);
			expect(response.status).toBe(200);
			expect(fetchMock).toHaveBeenCalledTimes(1);
			expect(server.recheck.mock.calls).toEqual([['sandbox/web', 7]]);
		}
	);

	it.each(writes)('%s is refused without the item that it belongs to', async (path, payload) => {
		const fetchMock = vi.fn();
		vi.stubGlobal('fetch', fetchMock);
		for (const item of [{}, { repo: 'sandbox', number: 7 }, { ...ITEM, number: '7' }])
			expect((await send(path, { ...item, ...payload })).status).toBe(400);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it.each([
		['threads/reply', { threadId: 'PRRT_1', body: 'Reply' }],
		['comment/edit', { commentId: 'PRRC_1', body: 'Reply' }]
	])('%s answers with the comment that GitHub saved', async (path, payload) => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => Response.json({ data: { written: { comment: SAVED_COMMENT } } }))
		);
		const response = await send(path, { ...ITEM, ...payload });
		expect(await response.json()).toEqual({
			comment: {
				id: 'PRRC_1',
				author: { login: 'ada', avatar: 'https://avatars.githubusercontent.com/u/1' },
				html: '<p>Reply</p>',
				body: 'Reply',
				at: '2026-12-01T10:00:00Z',
				url: 'https://github.com/sandbox/web/pull/7#discussion_r1',
				pending: false,
				canEdit: true,
				canDelete: true
			}
		});
	});

	it('answers without waiting for the refresh to finish', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => Response.json({ data: {} }))
		);
		const server = harness();
		server.recheck.mockReturnValue(new Promise<{ ok: boolean }>(() => {}));
		const waitUntil = vi.fn();
		const response = await send('review/submit', { ...ITEM, ...submittedReview }, server, {
			...executionCtx,
			waitUntil
		});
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
			const fetchMock = vi.fn(mutationAnswer);
			vi.stubGlobal('fetch', fetchMock);
			const server = harness();
			const response = await send('review/submit', { ...ITEM, ...submittedReview }, server);
			expect(response.status).toBe(status);
			expect(await response.json()).toEqual({ error });
			expect(fetchMock).toHaveBeenCalledTimes(1);
			expect(server.recheck).not.toHaveBeenCalled();
		}
	);
});
