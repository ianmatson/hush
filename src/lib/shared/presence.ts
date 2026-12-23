import { MINUTE_MS } from './durations';

export const PRESENCES = ['focused', 'visible', 'hidden'] as const;
export type Presence = (typeof PRESENCES)[number];

export const FOCUS_LASTS_MS = 5 * MINUTE_MS;
export const PRESENCE_LASTS_MS = 5 * MINUTE_MS;
export const PRESENCE_RENEW_MS = 4 * MINUTE_MS;
export const PRESENCE_CHECK_MS = MINUTE_MS;

export interface PageUse {
	visible: boolean;
	focused: boolean;
	activeAt: number;
}

export interface PresenceReport {
	presence: Presence;
	at: number;
}

export const isPresence = (value: unknown): value is Presence =>
	PRESENCES.includes(value as Presence);

export function presenceOf({ visible, focused, activeAt }: PageUse, now: number): Presence {
	if (!visible) return 'hidden';
	return focused && now - activeAt < FOCUS_LASTS_MS ? 'focused' : 'visible';
}

export const reportIsDue = (last: PresenceReport | null, presence: Presence, now: number) =>
	last?.presence !== presence || (presence !== 'hidden' && now - last.at >= PRESENCE_RENEW_MS);

export interface PresenceLease {
	focusedUntil: number;
	visibleUntil: number;
}

export const NOT_PRESENT: PresenceLease = { focusedUntil: 0, visibleUntil: 0 };

export function leaseOf(presence: Presence, now: number): PresenceLease {
	const until = now + PRESENCE_LASTS_MS;
	return {
		focusedUntil: presence === 'focused' ? until : 0,
		visibleUntil: presence === 'hidden' ? 0 : until
	};
}

export const longestLease = (leases: PresenceLease[]): PresenceLease => ({
	focusedUntil: Math.max(0, ...leases.map((lease) => lease.focusedUntil)),
	visibleUntil: Math.max(0, ...leases.map((lease) => lease.visibleUntil))
});
