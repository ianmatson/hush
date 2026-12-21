import { Hono } from 'hono';
import { afterEach, expect, it, vi } from 'vitest';
import type { AppEnv } from '../app';
import type { Env, UserRow } from '../db';

vi.mock('../db', () => ({ userToken: vi.fn(async () => 'test-token') }));
const { default: actions } = await import('../routes/actions');

afterEach(() => vi.unstubAllGlobals());

const HEAD = 'a'.repeat(40);
const RUNS = 'https://api.github.com/repos/acme/web/actions/runs';

function approveRuns(github: (url: string) => Response) {
	const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => github(String(url)));
	vi.stubGlobal('fetch', fetchMock);
	const env = {
		WORKSPACE: { idFromName: () => 'test', get: () => ({ recheck: async () => ({ ok: true }) }) }
	} as unknown as Env;
	const app = new Hono<AppEnv>();
	app.use('*', async (c, next) => {
		c.set('user', { id: 1 } as UserRow);
		await next();
	});
	app.route('/', actions);
	const executionCtx = {
		waitUntil: () => {},
		passThroughOnException: () => {},
		props: {}
	} as unknown as ExecutionContext;
	const response = app.request(
		'/api/actions',
		{
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ repo: 'acme/web', number: 7, action: 'approve_runs', sha: HEAD })
		},
		env,
		executionCtx
	);
	const writes = () =>
		fetchMock.mock.calls
			.filter(([, init]) => init?.method === 'POST')
			.map(([url]) => String(url).replace(`${RUNS}/`, ''));
	return { response, writes };
}

const waiting = (...ids: number[]) => Response.json({ workflow_runs: ids.map((id) => ({ id })) });

it('approves each run that waits on the head commit', async () => {
	const { response, writes } = approveRuns((url) =>
		url.includes('status=action_required') ? waiting(11, 12) : new Response(null, { status: 201 })
	);
	expect((await response).status).toBe(200);
	expect(writes()).toEqual(['11/approve', '12/approve']);
});

it('runs the workflow again when GitHub refuses the approval', async () => {
	const { response, writes } = approveRuns((url) => {
		if (url.includes('status=action_required')) return waiting(11);
		if (url.endsWith('/approve'))
			return Response.json(
				{ message: 'This run is not from a fork pull request' },
				{ status: 403 }
			);
		return new Response(null, { status: 201 });
	});
	expect((await response).status).toBe(200);
	expect(writes()).toEqual(['11/approve', '11/rerun']);
});

it('tells you when no run waits', async () => {
	const { response, writes } = approveRuns(() => waiting());
	expect((await response).status).toBe(400);
	expect(writes()).toEqual([]);
});

it('reports a failed lookup and approves nothing', async () => {
	const { response, writes } = approveRuns(() => new Response(null, { status: 500 }));
	expect((await response).status).toBe(502);
	expect(writes()).toEqual([]);
});
