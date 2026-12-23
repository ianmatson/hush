import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import type { AppEnv } from '../app';
import type { Env, UserRow } from '../db';
import dashboard from '../routes/dashboard';

function asking(workspace: Record<string, unknown>) {
	const env = {
		WORKSPACE: { idFromName: () => 'test', get: () => workspace }
	} as unknown as Env;
	const app = new Hono<AppEnv>();
	app.use('*', async (c, next) => {
		c.set('user', { id: 1, login: 'ian' } as UserRow);
		await next();
	});
	app.route('/', dashboard);
	return (path: string) => app.request(path, {}, env);
}

describe('/api/searches/items', () => {
	it('gives the answer of the workspace to the search as you wrote it', async () => {
		const searchItems = vi.fn(async () => ({ rows: [] }));
		const res = await asking({ searchItems })(
			`/api/searches/items?q=${encodeURIComponent('is:pr (label:a OR label:b)')}`
		);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ rows: [] });
		expect(searchItems).toHaveBeenCalledWith('is:pr (label:a OR label:b)');
	});

	it('refuses an empty, too long, or wrong search before it asks GitHub', async () => {
		const searchItems = vi.fn();
		const ask = asking({ searchItems });
		for (const q of ['', '   ', 'x'.repeat(257), 'is:nonsense', '(label:a'])
			expect((await ask(`/api/searches/items?q=${encodeURIComponent(q)}`)).status).toBe(400);
		expect(searchItems).not.toHaveBeenCalled();
	});

	it('gives the reason when the search fails', async () => {
		const searchItems = async () => {
			throw new Error('GitHub asked Hush to wait. Try again in 5 minutes.');
		};
		const res = await asking({ searchItems })('/api/searches/items?q=is:pr');
		expect(res.status).toBe(502);
		expect(await res.json()).toEqual({
			error: 'GitHub asked Hush to wait. Try again in 5 minutes.'
		});
	});
});
