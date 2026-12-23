import { webcrypto } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const wranglerRequire = createRequire(
	createRequire(import.meta.url).resolve('wrangler/package.json')
);
const { build } = wranglerRequire('esbuild');
const { Miniflare, convertV4MiniflareOptions } = wranglerRequire('miniflare');
const root = resolve(import.meta.dirname, '..');

export const origin = 'https://app.example.test';

export const hash = async (value) =>
	Buffer.from(await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(value))).toString(
		'base64url'
	);

async function bundle(script) {
	const { outputFiles } = await build({
		stdin: { contents: script, resolveDir: root, sourcefile: 'workerd-fixture.ts', loader: 'ts' },
		bundle: true,
		write: false,
		format: 'esm',
		platform: 'browser',
		target: 'es2022',
		conditions: ['workerd', 'browser'],
		external: ['cloudflare:*']
	});
	return outputFiles[0].text;
}

async function migrate(db) {
	const folder = join(root, 'migrations');
	for (const name of (await readdir(folder)).filter((file) => file.endsWith('.sql')).sort()) {
		const sql = await readFile(join(folder, name), 'utf8');
		await db.exec(sql.replace(/--[^\n]*/g, '').replace(/\n/g, ' '));
	}
}

const noNetwork = async () => {
	throw new Error('External network is blocked in this fixture');
};

export async function startWorker({ script, classes = {}, bindings = {}, network = noNetwork }) {
	const temporary = await mkdtemp(join(tmpdir(), 'hush-workerd-'));
	const options = convertV4MiniflareOptions({
		modules: true,
		script: await bundle(script),
		compatibilityDate: '2026-07-01',
		durableObjects: Object.fromEntries(
			Object.entries({
				POLLER: 'Poller',
				WORKSPACE: 'Workspace',
				MCP_AUTH: 'McpAuthorization',
				...classes
			}).map(([binding, className]) => [binding, { className, useSQLite: true }])
		),
		d1Databases: ['DB'],
		bindings: { APP_URL: origin, ...bindings },
		serviceBindings: { ASSETS: async ({ url }) => new Response(`asset ${new URL(url).pathname}`) },
		outboundService: network,
		durableObjectsPersist: false,
		d1Persist: false
	});
	options.resourceTmpPath = temporary;
	const mf = new Miniflare(options);
	const db = await mf.getD1Database('DB');
	await migrate(db);
	return {
		db,
		request: (path, init) => mf.dispatchFetch(`${origin}${path}`, init),
		async stop() {
			await mf.dispose();
			await rm(temporary, { recursive: true, force: true });
		}
	};
}
