import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { hash, origin, startWorker } from './workerd.mjs';

const SECOND = 1000;
const HOUR = 3600 * SECOND;
const secret = 'synthetic-webhook-secret';
const started = Date.now();
const iso = (at) => new Date(at).toISOString();

const script = `
import app, { Workspace, McpAuthorization, Poller } from './worker/index.ts';
import { encryptSecret } from './worker/crypto.ts';
export class FixtureWorkspace extends Workspace {
  async alarmAt() { return this.ctx.storage.getAlarm(); }
  async readGithubWithoutDatabase() {
    const env = this.env;
    await this.active();
    this.env = {...env, DB: {prepare() { throw new Error('D1 is down'); }}};
    await this.readGithubNow();
    this.env = env;
  }
  async readGithubNow() {
    (await this.active()).refreshEverything(Date.now());
    await this.settle();
    await this.ctx.storage.deleteAlarm();
    await this.alarm();
  }
  hasData() { return this.store.exists(); }
  async fetch(request) {
    if (!request.url.endsWith('/live-of-an-older-version')) return super.fetch(request);
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    return new Response(null, {status: 101, webSocket: client});
  }
  sleep() { this.engine = null; }
  openTabs() { return this.ctx.getWebSockets().filter((socket) => socket.readyState === WebSocket.OPEN).length; }
  plans(queries) {
    return queries.map((sql) => this.ctx.storage.sql.exec('EXPLAIN QUERY PLAN ' + sql).toArray().map((row) => row.detail).join('; '));
  }
}
export { McpAuthorization, Poller };
export default { async fetch(request, env, ctx) {
  const path = new URL(request.url).pathname;
  const workspace = env.WORKSPACE.get(env.WORKSPACE.idFromName('1'));
  if (path === '/__fixture/token') return Response.json(await encryptSecret('synthetic-token', env.TOKEN_ENC_KEY, 'user:1:token'));
  if (path === '/__fixture/alarm') return Response.json(await workspace.alarmAt());
  if (path === '/__fixture/database-down') { await workspace.readGithubWithoutDatabase(); return Response.json(await workspace.alarmAt()); }
  if (path === '/__fixture/tabs') return Response.json(await workspace.openTabs());
  if (path === '/__fixture/late-socket') return workspace.fetch('https://workspace/live?session=ended&endsAt=' + (Date.now() + 60000), request);
  if (path === '/__fixture/older-socket') return workspace.fetch('https://workspace/live-of-an-older-version', request);
  if (path === '/__fixture/read-github') { await workspace.readGithubNow(); return Response.json({alarmAt: await workspace.alarmAt(), hasData: await workspace.hasData()}); }
  if (path === '/__fixture/sleep') { await workspace.sleep(); return Response.json({ok: true}); }
  if (path === '/__fixture/plans') return Response.json(await workspace.plans(await request.json()));
  return app.fetch(request, env, ctx);
}};
`;

const pull = { title: 'First title', updatedAt: started - HOUR };
const asked = [];
const pullNode = () => ({
	__typename: 'PullRequest',
	id: 'PR_1',
	number: 1,
	title: pull.title,
	url: 'https://github.com/sandbox/web/pull/1',
	state: 'OPEN',
	createdAt: iso(started - 2 * HOUR),
	updatedAt: iso(pull.updatedAt),
	mergeable: 'MERGEABLE',
	baseRefName: 'main',
	repository: {
		nameWithOwner: 'sandbox/web',
		databaseId: 555,
		defaultBranchRef: { name: 'main' }
	},
	author: { login: 'synthetic-user', __typename: 'User' }
});

const answers = [
	['organizations', () => ({ viewer: { organizations: { nodes: [] } } })],
	['nodes(ids', ({ ids }) => ({ nodes: ids.map(pullNode) })],
	[
		'search(',
		(_, query) =>
			Object.fromEntries(
				[...query.matchAll(/(s\d+): search/g)].map(([, alias]) => [alias, { nodes: [pullNode()] }])
			)
	]
];

async function github(request) {
	const { query, variables } = await request.json();
	const [kind, answer] = answers.find(([word]) => query.includes(word));
	asked.push(kind);
	return Response.json(
		{ data: answer(variables, query) },
		{
			headers: {
				'X-RateLimit-Limit': '5000',
				'X-RateLimit-Remaining': '4900',
				'X-RateLimit-Reset': String(Math.floor((started + HOUR) / SECOND))
			}
		}
	);
}

const worker = await startWorker({
	script,
	classes: { WORKSPACE: 'FixtureWorkspace' },
	bindings: {
		TOKEN_ENC_KEY: randomBytes(32).toString('base64url'),
		GITHUB_APP_ID: '1',
		GITHUB_WEBHOOK_SECRET: secret
	},
	network: github
});
const { db, request } = worker;

async function until(what, check, limit = 5 * SECOND) {
	for (const end = Date.now() + limit; Date.now() < end;) {
		const found = await check();
		if (found) return found;
		await new Promise((resolve) => setTimeout(resolve, 20));
	}
	assert.fail(`Timed out: ${what}`);
}

async function signIn(sid, endsAt = started + HOUR) {
	await db
		.prepare(
			"INSERT INTO sessions (id_hash, user_id, created_at, expires_at, last_seen_at, label) VALUES (?, 1, ?, ?, ?, 'fixture')"
		)
		.bind(await hash(sid), started, endsAt, started)
		.run();
	const headers = { Cookie: `hush_sid=${sid}`, Origin: origin };
	const res = await request('/api/live', { headers: { ...headers, Upgrade: 'websocket' } });
	const messages = [];
	res.webSocket.addEventListener('message', ({ data }) => messages.push(JSON.parse(data)));
	res.webSocket.accept();
	return {
		messages,
		say: (presence) => res.webSocket.send(presence),
		call: (path, method = 'GET') => request(path, { method, headers }),
		patches: () => messages.filter((m) => m.type === 'items').map((m) => m.patch)
	};
}

async function openSocket(path) {
	const { webSocket } = await request(path, { headers: { Upgrade: 'websocket' } });
	const ended = new Promise((resolve) => webSocket.addEventListener('close', resolve));
	webSocket.accept();
	return ended;
}

const openTabs = async () => (await request('/__fixture/tabs')).json();

const endOfRun = (...tabs) =>
	until('the end of a run', () => tabs.every(({ messages }) => messages.at(-1)?.type === 'status'));

try {
	const token = await (await request('/__fixture/token')).json();
	await db
		.prepare(
			"INSERT INTO users (id, login, token_ct, token_iv, scopes, created_at, updated_at) VALUES (1, 'synthetic-user', ?, ?, 'repo', ?, ?)"
		)
		.bind(token.ct, token.iv, started, started)
		.run();

	const desk = await signIn('desk');
	const phone = await signIn('phone');
	assert.equal((await desk.call('/api/sync', 'POST')).status, 200);
	await endOfRun(desk, phone);
	const { rows, revision } = await (await desk.call('/api/items')).json();
	assert.deepEqual(
		rows.map((row) => row.title),
		['First title']
	);
	assert.ok(phone.patches().some((patch) => patch?.rows.some((row) => row.itemId === 'PR_1')));

	pull.title = 'Second title';
	pull.updatedAt = Date.now();
	desk.messages.length = asked.length = 0;
	const body = JSON.stringify({
		action: 'edited',
		repository: { id: 555, owner: { login: 'sandbox' } },
		pull_request: { number: 1 }
	});
	const sentAt = Date.now();
	const delivered = await request('/api/github/webhook', {
		method: 'POST',
		headers: {
			'X-GitHub-Event': 'pull_request',
			'X-Hub-Signature-256': `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`
		},
		body
	});
	assert.equal(delivered.status, 202);
	const patch = await until('a patch after the webhook', () => desk.patches()[0]);
	const webhookMs = Date.now() - sentAt;
	assert.deepEqual([patch.from, patch.revision], [revision, revision + 1]);
	assert.deepEqual(
		patch.rows.map((row) => row.title),
		['Second title']
	);
	assert.deepEqual(asked, ['nodes(ids']);

	await endOfRun(desk);
	const quiet = desk.messages.length;
	const olderEnd = openSocket('/__fixture/older-socket');
	await until('the older tab', async () => (await openTabs()) === 3);
	await request('/__fixture/sleep');
	desk.say('focused');
	const nextPulse = await until('a pulse within a minute', async () => {
		const at = await (await request('/__fixture/alarm')).json();
		return at && at <= Date.now() + 61 * SECOND ? at : null;
	});
	assert.ok(nextPulse > Date.now());
	assert.equal(desk.messages.length, quiet);

	const retryAt = await (await request('/__fixture/database-down')).json();
	assert.ok(retryAt > Date.now() && retryAt <= Date.now() + 61 * SECOND);
	assert.equal((await olderEnd).code, 4401);

	const plans = await (
		await request('/__fixture/plans', {
			method: 'POST',
			body: JSON.stringify([
				"SELECT * FROM alerts WHERE item_id = 'PR_1' AND json_extract(delivery, '$.status') = 'pending'",
				"SELECT * FROM alerts WHERE json_extract(delivery, '$.status') = 'pending' ORDER BY created_at",
				"SELECT reasons FROM alerts WHERE item_id = 'PR_1' AND json_extract(delivery, '$.status') = 'sent'",
				'SELECT * FROM alerts ORDER BY created_at DESC LIMIT 100',
				'DELETE FROM alerts WHERE created_at < 1'
			])
		})
	).json();
	['alerts_pending', 'alerts_pending', 'alerts_sent', 'alerts_by_age', 'alerts_by_age'].forEach(
		(index, n) => assert.match(plans[n], new RegExp(`USING INDEX ${index}\\b`))
	);

	assert.deepEqual(await (await desk.call('/api/account/sessions', 'DELETE')).json(), { ended: 1 });
	assert.equal(await openTabs(), 1);
	assert.equal((await phone.call('/api/items')).status, 401);

	const brief = await signIn('brief', Date.now() + 2 * SECOND);
	assert.equal(await openTabs(), 2);
	await new Promise((resolve) => setTimeout(resolve, 2 * SECOND));
	desk.messages.length = phone.messages.length = brief.messages.length = 0;
	assert.equal((await desk.call('/api/sync', 'POST')).status, 200);
	assert.equal(await openTabs(), 1);
	await endOfRun(desk);
	assert.deepEqual([...phone.messages, ...brief.messages], []);

	assert.equal((await desk.call('/api/auth/logout', 'POST')).status, 200);
	assert.equal(await openTabs(), 0);

	assert.equal((await openSocket('/__fixture/late-socket')).code, 4401);

	const gone = await request('/_app/immutable/chunks/gone.js');
	assert.deepEqual([gone.status, gone.headers.get('Cache-Control')], [404, 'no-store']);
	for (const page of ['/acme/web/pull/7', '/oauth/consent'])
		assert.equal(await (await request(page)).text(), 'asset /index.html');

	const readGithub = async () => (await request('/__fixture/read-github')).json();
	assert.equal((await readGithub()).hasData, true);
	await db.prepare('DELETE FROM users WHERE id = 1').run();
	assert.deepEqual(await readGithub(), {
		alarmAt: null,
		hasData: false
	});

	console.log(
		`workerd: a webhook reaches an open tab in ${webhookMs} ms with one GitHub request and one changed row; a failed run wakes again; a socket ends with its session, and one from an older version ends at the next run; a file of another version is never stored; a workspace ends with its user; alert reads use their indexes.`
	);
} finally {
	await worker.stop();
}
