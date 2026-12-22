import { MINUTE_MS } from '../../src/lib/shared/durations';
import { mayBuzzAgain, type DeliveryState, type PushMark } from '../../src/lib/shared/push-policy';
import { inQuietHours } from '../../src/lib/shared/quiet';
import { parseGitHubItemUrl } from '../../src/lib/shared/item-page';
import type { SubjectFacts } from '../../src/lib/shared/subject';
import type { AlertDTO, AlertItem, Settings } from '../../src/lib/shared/types';
import type { ItemId } from '../../src/lib/model/types';
import type { PushMessage } from '../webpush';
import type { StoredAlert } from './store';
import { MAX_INDIVIDUAL_PUSHES } from './work';

export const DIGEST_LINES = 4;
export const QUIET_RECHECK_MS = 5 * MINUTE_MS;
const SENT_AT_ONCE_MS = MINUTE_MS;

export type SkipReason = 'held' | 'repeat' | 'app-open' | 'no-channel';

export interface DeliveryContext {
	settings: Pick<
		Settings,
		| 'pushRepeat'
		| 'pushWhileOpen'
		| 'pushUrgentNow'
		| 'smartDecisions'
		| 'quietHours'
		| 'pushDigestMinutes'
		| 'pushLimit'
	>;
	now: number;
	origin: string;
	hasChannel: boolean;
	appInFocus: boolean;
	appSeenAt: number;
	state: DeliveryState;
	lastPushOf(itemId: ItemId): PushMark | null;
	heldByAttention(itemId: ItemId): boolean;
	urgent(itemId: ItemId): boolean;
	tagOf(itemId: ItemId): string;
}

export interface Outgoing {
	message: PushMessage;
	alertIds: string[];
	digest: boolean;
}

export interface DeliveryPlan {
	skip: { alertId: string; reason: SkipReason }[];
	next: Outgoing | null;
	waitUntil: number | null;
}

const messageOf = (alert: StoredAlert, ctx: DeliveryContext): PushMessage => ({
	title: alert.title,
	body: alert.body,
	url: alert.url,
	tag: ctx.tagOf(alert.itemId)
});

const itemInAlert = ({ url, body }: StoredAlert): AlertItem => {
	const { repo, number, kind } = parseGitHubItemUrl(url)!;
	const [title] = body.split('\n');
	return { repo, number, kind, title };
};

export function historyEntryOf(alert: StoredAlert, facts?: SubjectFacts): AlertDTO {
	const { repo, number, kind, title, author, authorAvatar } = facts ?? itemInAlert(alert);
	return {
		id: alert.id,
		sentAt: alert.createdAt,
		title: alert.title,
		item: { repo, number, kind, title, author, authorAvatar }
	};
}

function digestOf(alerts: StoredAlert[], duringQuiet: boolean, origin: string): PushMessage {
	return {
		title: `${alerts.length} alerts${duringQuiet ? ' while quiet' : ''}`,
		body: alerts
			.slice(-DIGEST_LINES)
			.map((alert) => alert.title)
			.join('\n'),
		url: `${origin}/`,
		tag: 'digest'
	};
}

function digestDueAt(alerts: StoredAlert[], { settings, state }: DeliveryContext): number | null {
	if (settings.pushDigestMinutes === null) return null;
	const window = settings.pushDigestMinutes * MINUTE_MS;
	const windowOver = state.lastDigestAt + window;
	const firstAlert = Math.min(...alerts.map((alert) => alert.createdAt));
	return firstAlert >= windowOver ? firstAlert + window : windowOver;
}

const retryAtOf = (alert: StoredAlert) =>
	alert.delivery.status === 'pending' ? (alert.delivery.retryAt ?? 0) : 0;

function limitFreesAt({ settings, now, state }: DeliveryContext): number | null {
	if (!settings.pushLimit) return null;
	const { count, minutes } = settings.pushLimit;
	const window = minutes * MINUTE_MS;
	const sendInTheWay = state.recentSends.filter((at) => at > now - window).at(-count);
	return sendInTheWay === undefined ? null : sendInTheWay + window;
}

export function planDelivery(pending: StoredAlert[], ctx: DeliveryContext): DeliveryPlan {
	const { settings, now } = ctx;
	const plan: DeliveryPlan = { skip: [], next: null, waitUntil: null };
	const skip = (alert: StoredAlert, reason: SkipReason) =>
		plan.skip.push({ alertId: alert.id, reason });
	const wait = (at: number) => {
		plan.waitUntil = Math.min(at, plan.waitUntil ?? at);
		return plan;
	};
	const cameWhileQuiet = ({ createdAt }: StoredAlert) =>
		inQuietHours(settings.quietHours, createdAt);
	const send = (alerts: StoredAlert[], digest = false) => {
		const message =
			alerts.length === 1
				? messageOf(alerts[0], ctx)
				: digestOf(alerts, alerts.every(cameWhileQuiet), ctx.origin);
		plan.next = { message, alertIds: alerts.map((alert) => alert.id), digest };
		return plan;
	};

	const sendable: StoredAlert[] = [];
	for (const alert of pending) {
		if (retryAtOf(alert) > now) wait(retryAtOf(alert));
		else if (!ctx.hasChannel) skip(alert, 'no-channel');
		else if (ctx.heldByAttention(alert.itemId)) skip(alert, 'held');
		else if (
			!alert.reasons.includes('snooze-over') &&
			!mayBuzzAgain(
				settings.pushRepeat,
				ctx.lastPushOf(alert.itemId),
				alert.reasons[0],
				ctx.appSeenAt
			)
		)
			skip(alert, 'repeat');
		else if (!settings.pushWhileOpen && ctx.appInFocus) skip(alert, 'app-open');
		else sendable.push(alert);
	}
	if (!sendable.length) return plan;

	if (inQuietHours(settings.quietHours, now)) return wait(now + QUIET_RECHECK_MS);
	const urgentNow = settings.smartDecisions && settings.pushUrgentNow;
	const urgent = urgentNow && sendable.find((alert) => ctx.urgent(alert.itemId));
	if (urgent) return send([urgent]);
	const digestDue = digestDueAt(sendable, ctx);
	if (digestDue !== null && now < digestDue) return wait(digestDue);
	const limitFrees = limitFreesAt(ctx);
	if (limitFrees !== null) return wait(limitFrees);
	if (digestDue !== null) return send(sendable, true);
	const waited = sendable.filter((alert) => now - alert.createdAt > SENT_AT_ONCE_MS);
	if (waited.length) return send(waited);
	return send(sendable.length > MAX_INDIVIDUAL_PUSHES ? sendable : sendable.slice(0, 1));
}
