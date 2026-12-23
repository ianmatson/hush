import type { LiveMessage, MeDTO } from '$lib/shared/types';
import { patchedItems, patchFits, type ItemsPatch } from '$lib/model/patch';
import type { ItemsResponse } from '$lib/model/present';
import { keys, queryClient } from '$lib/queries';
import { live } from '$lib/live-state.svelte';
import {
	PRESENCE_CHECK_MS,
	presenceOf,
	reportIsDue,
	type PresenceReport
} from '$lib/shared/presence';
import { SESSION_ENDED_CODE } from '$lib/shared/session';

/**
 * The live socket to your Durable Object. While it is open, the server says what changed and the
 * tab refetches only that; the timed refetches pause (see `whileOffline` in queries.ts). While it
 * is down, those timers run, and the socket reconnects with backoff.
 */
const PING_EVERY = 30_000;
const MAX_BACKOFF = 60_000;

export async function showItems(patch: ItemsPatch | null) {
	const shown = queryClient.getQueryData<ItemsResponse>(keys.items);
	const loading = queryClient.isFetching({ queryKey: keys.items }) > 0;
	if (patch && shown && !loading && patchFits(shown, patch))
		return queryClient.setQueryData(keys.items, patchedItems(shown, patch));
	await queryClient.cancelQueries({ queryKey: keys.items });
	return queryClient.invalidateQueries({ queryKey: keys.items });
}

function apply(m: LiveMessage) {
	switch (m.type) {
		case 'alerts':
			return queryClient.invalidateQueries({ queryKey: keys.alerts });
		case 'items':
			return showItems(m.patch);
		case 'settings':
			return queryClient.invalidateQueries({ queryKey: keys.me });
		case 'syncing':
			live.syncing = m.on;
			return;
		case 'status':
			// No request: the message has the values.
			return queryClient.setQueryData<MeDTO>(keys.me, (old) =>
				old
					? {
							...old,
							lastPollAt: m.lastPollAt,
							nextPollAt: m.nextPollAt,
							lastPollError: m.lastPollError,
							slowedUntil: m.slowedUntil
						}
					: old
			);
	}
}

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;

function reportPresence(socket: () => WebSocket | null) {
	let activeAt = Date.now();
	let last: PresenceReport | null = null;
	const report = (focused = document.hasFocus()) => {
		const ws = socket();
		if (ws?.readyState !== WebSocket.OPEN) return;
		const now = Date.now();
		const visible = document.visibilityState === 'visible';
		const presence = presenceOf({ visible, focused, activeAt }, now);
		if (!reportIsDue(last, presence, now)) return;
		last = { presence, at: now };
		ws.send(presence);
	};
	const active = () => {
		activeAt = Date.now();
		report();
	};
	const blurred = () => report(false);
	const check = setInterval(() => report(), PRESENCE_CHECK_MS);
	window.addEventListener('focus', active);
	window.addEventListener('blur', blurred);
	document.addEventListener('visibilitychange', active);
	for (const type of ACTIVITY_EVENTS) window.addEventListener(type, active, { passive: true });
	return {
		connected() {
			last = null;
			report();
		},
		stop() {
			clearInterval(check);
			window.removeEventListener('focus', active);
			window.removeEventListener('blur', blurred);
			document.removeEventListener('visibilitychange', active);
			for (const type of ACTIVITY_EVENTS) window.removeEventListener(type, active);
		}
	};
}

/** Open the socket (once per page, when signed in); returns a function that closes it. */
export function connectLive(): () => void {
	let ws: WebSocket | null = null;
	let retry: ReturnType<typeof setTimeout> | undefined;
	let ping: ReturnType<typeof setInterval> | undefined;
	let backoff = 1000;
	let stopped = false;

	const open = () => {
		const proto = location.protocol === 'https:' ? 'wss' : 'ws';
		ws = new WebSocket(`${proto}://${location.host}/api/live`);
		ws.onopen = () => {
			live.connected = true;
			presence.connected();
			backoff = 1000;
			ping = setInterval(() => ws?.readyState === WebSocket.OPEN && ws.send('ping'), PING_EVERY);
			for (const queryKey of [keys.items, keys.alerts, keys.me])
				void queryClient.invalidateQueries({ queryKey });
		};
		ws.onmessage = (e) => {
			if (e.data === 'pong') return;
			try {
				apply(JSON.parse(e.data) as LiveMessage);
			} catch {
				// Not ours.
			}
		};
		ws.onclose = ({ code }) => {
			live.connected = false;
			live.syncing = false;
			clearInterval(ping);
			if (stopped) return;
			if (code === SESSION_ENDED_CODE) void queryClient.invalidateQueries({ queryKey: keys.me });
			retry = setTimeout(open, backoff);
			backoff = Math.min(backoff * 2, MAX_BACKOFF);
		};
	};

	// Phones drop sockets in the background: coming back reconnects at once.
	const onVisible = () => {
		if (document.visibilityState !== 'visible' || stopped) return;
		if (!ws || ws.readyState === WebSocket.CLOSED) {
			clearTimeout(retry);
			backoff = 1000;
			open();
		}
	};
	document.addEventListener('visibilitychange', onVisible);
	const presence = reportPresence(() => ws);
	open();
	return () => {
		stopped = true;
		clearTimeout(retry);
		clearInterval(ping);
		presence.stop();
		document.removeEventListener('visibilitychange', onVisible);
		ws?.close();
		live.connected = false;
		live.syncing = false;
	};
}
