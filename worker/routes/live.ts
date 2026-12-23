import { routes, workspace } from '../app';
import { socketUrl } from '../workspace/socket';

// --- Live updates ------------------------------------------------------------------------

/**
 * The tab's WebSocket to its user's Durable Object, which says what changed (see
 * Workspace.broadcast and src/lib/live.svelte.ts). The session check ran before this, like for
 * every /api route; the socket ends with that session.
 */
const app = routes().get('/api/live', (c) => {
	if (c.req.header('Upgrade') !== 'websocket')
		return c.json({ error: 'Expected a WebSocket' }, 426);
	// A page on another site must not open your socket (cross-site WebSocket hijacking).
	const origin = c.req.header('Origin');
	if (origin && origin !== new URL(c.req.url).origin)
		return c.json({ error: 'Cross-origin request' }, 403);
	return workspace(c.env, c.get('user').id).fetch(
		new Request(socketUrl(c.get('session')), c.req.raw)
	);
});

export default app;
