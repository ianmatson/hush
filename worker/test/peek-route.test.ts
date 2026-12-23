import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import type { PeekDTO } from '../../src/lib/shared/types';
import type { AppEnv } from '../app';
import type { Env, UserRow } from '../db';

vi.mock('../db', () => ({ userToken: vi.fn(async () => 'test-token') }));
vi.mock('../github', async (importOriginal) => ({
	...(await importOriginal<typeof import('../github')>()),
	fetchPeek: vi.fn()
}));

const { default: subjects } = await import('../routes/subjects');
const { fetchPeek } = await import('../github');

describe('peek', () => {
	it('answers at once, and tells the workspace which version of the item it saw', async () => {
		const sighted = vi.fn(() => new Promise<void>(() => {}));
		const env = {
			WORKSPACE: { idFromName: () => 'test', get: () => ({ sighted }) }
		} as unknown as Env;
		const waitUntil = vi.fn();
		const app = new Hono<AppEnv>();
		app.use('*', async (c, next) => {
			c.set('user', { id: 1, login: 'ian' } as UserRow);
			await next();
		});
		app.route('/', subjects);
		const fingerprint = {
			id: 'PR_1',
			updatedAt: '2026-12-01T10:00:00Z',
			ci: null,
			reviewDecision: null,
			mergeable: null
		};
		const peek = { kind: 'pr', number: 1, title: 'Fix', fingerprint } as PeekDTO;
		vi.mocked(fetchPeek).mockResolvedValue(peek);
		const res = await app.request('/api/peek/sandbox/web/1', {}, env, {
			waitUntil,
			passThroughOnException: () => {},
			props: {}
		} as unknown as ExecutionContext);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual(peek);
		expect(sighted).toHaveBeenCalledWith(fingerprint);
		expect(waitUntil).toHaveBeenCalledWith(expect.any(Promise));
	});
});
