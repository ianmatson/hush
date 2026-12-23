import { readdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DAY_MS } from '../../src/lib/shared/durations';
import { decryptSecret, encryptSecret, sha256 } from '../crypto';
import { sqliteD1 } from './d1-fixture';

vi.mock('cloudflare:workers', () => ({ DurableObject: class {}, WorkerEntrypoint: class {} }));

const { default: app } = await import('../index');

const APP_URL = 'https://app.example.test';
const KEY = randomBytes(32).toString('base64url');
const migrations = readdirSync('migrations')
	.filter((file) => file.endsWith('.sql'))
	.sort()
	.map((file) => `migrations/${file}`);

interface GithubUser {
	status: number;
	scopes?: string;
}

function signedIn() {
	const { db, d1 } = sqliteD1(migrations);
	const workspace = {
		start: vi.fn(async () => undefined),
		stop: vi.fn(async () => undefined),
		sessionsEnded: vi.fn(async (_: string[]) => undefined)
	};
	const env = {
		DB: d1,
		APP_URL,
		TOKEN_ENC_KEY: KEY,
		GITHUB_CLIENT_ID: 'client',
		GITHUB_CLIENT_SECRET: 'secret',
		WORKSPACE: { idFromName: (name: string) => name, get: () => workspace }
	};
	const tokens: Record<string, GithubUser> = { app: { status: 200, scopes: 'repo' } };
	const revoked: string[] = [];
	vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
		if (url.endsWith('/login/oauth/access_token')) return Response.json({ access_token: 'app' });
		if (url.endsWith('/applications/client/grant')) {
			revoked.push(JSON.parse(String(init.body)).access_token);
			return new Response(null, { status: 204 });
		}
		const token = new Headers(init.headers).get('Authorization')!.replace('Bearer ', '');
		const { status, scopes = '' } = tokens[token];
		const user = { id: 1, login: 'alex', name: 'Alex', avatar_url: '' };
		return Response.json(status === 200 ? user : { message: 'No' }, {
			status,
			headers: { 'X-OAuth-Scopes': scopes }
		});
	});
	const addUser = async (source: 'app' | 'own', token: string) => {
		const own = await encryptSecret(token, KEY, 'user:1:token');
		const signIn = await encryptSecret('app', KEY, 'user:1:app_token');
		db.prepare(
			`INSERT INTO users (id, login, token_ct, token_iv, scopes, token_source, app_token_ct, app_token_iv, created_at, updated_at)
       VALUES (1, 'alex', ?, ?, '', ?, ?, ?, 0, 0)`
		).run(own.ct, own.iv, source, signIn.ct, signIn.iv);
	};
	const addSession = async (sid: string) => {
		const now = Date.now();
		db.prepare(
			'INSERT INTO sessions (id_hash, user_id, created_at, expires_at, last_seen_at) VALUES (?, 1, ?, ?, ?)'
		).run(await sha256(sid), now, now + DAY_MS, now);
	};
	const storedToken = () => {
		const row = db.prepare('SELECT token_ct, token_iv, token_source FROM users').get() as {
			token_ct: string;
			token_iv: string;
			token_source: string;
		};
		return decryptSecret(row.token_ct, row.token_iv, KEY, 'user:1:token').then((token) => ({
			token,
			source: row.token_source
		}));
	};
	const request = (path: string, method = 'GET', cookie = '') =>
		app.request(
			`${APP_URL}${path}`,
			{ method, headers: { Cookie: cookie, Origin: APP_URL } },
			env,
			{ waitUntil: () => {}, passThroughOnException: () => {}, props: {} }
		);
	const callback = () =>
		request('/api/auth/callback?state=s&code=c', 'GET', 'hush_oauth=s.verifier.');
	return { db, workspace, tokens, revoked, addUser, addSession, storedToken, request, callback };
}

describe('sign in with your own token in use', () => {
	let h: ReturnType<typeof signedIn>;
	beforeEach(async () => {
		h = signedIn();
		await h.addUser('own', 'mine');
	});

	it('keeps a token that GitHub accepts, whatever its scopes', async () => {
		h.tokens.mine = { status: 200, scopes: 'public_repo' };
		expect((await h.callback()).headers.get('Location')).toBe(`${APP_URL}/v?signed_in=1`);
		expect(await h.storedToken()).toEqual({ token: 'mine', source: 'own' });
	});

	it('keeps it while GitHub has a problem', async () => {
		h.tokens.mine = { status: 503 };
		await h.callback();
		expect(await h.storedToken()).toEqual({ token: 'mine', source: 'own' });
	});

	it('replaces a token that GitHub rejects', async () => {
		h.tokens.mine = { status: 401 };
		await h.callback();
		expect(await h.storedToken()).toEqual({ token: 'app', source: 'app' });
	});
});

describe('ending sessions', () => {
	it('closes the sockets of exactly the sessions that ended', async () => {
		const h = signedIn();
		await h.addUser('app', 'app');
		for (const sid of ['desk', 'phone', 'tablet']) await h.addSession(sid);
		const others = await h.request('/api/account/sessions', 'DELETE', 'hush_sid=desk');
		expect(await others.json()).toEqual({ ended: 2 });
		expect(new Set(h.workspace.sessionsEnded.mock.calls[0][0])).toEqual(
			new Set([await sha256('phone'), await sha256('tablet')])
		);
		await h.request('/api/auth/logout', 'POST', 'hush_sid=desk');
		expect(h.workspace.sessionsEnded).toHaveBeenLastCalledWith([await sha256('desk')]);
		expect(h.db.prepare('SELECT id_hash FROM sessions').all()).toEqual([]);
	});

	it('gives back the GitHub access when you delete the account', async () => {
		const h = signedIn();
		await h.addUser('own', 'mine');
		await h.addSession('desk');
		expect((await h.request('/api/account', 'DELETE', 'hush_sid=desk')).status).toBe(200);
		expect(h.workspace.stop).toHaveBeenCalled();
		expect(h.revoked).toEqual(['app']);
		expect(h.db.prepare('SELECT id FROM users').all()).toEqual([]);
	});
});
