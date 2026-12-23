import { describe, expect, it } from 'vitest';
import { MINUTE_MS } from '../../src/lib/shared/durations';
import { facts, NOW } from '../../src/lib/model/testing';
import {
	historyEntryOf,
	planDelivery,
	type DeliveryContext,
	type Outgoing
} from '../workspace/deliver';
import type { StoredAlert } from '../workspace/store';

const alert = (n: number, reasons: StoredAlert['reasons'] = ['review-requested']): StoredAlert => ({
	id: `PR_${n}@${n}:${reasons.join('+')}`,
	itemId: `PR_${n}`,
	reasons,
	title: `Alert ${n}`,
	body: `Change ${n}\nPostHog/posthog`,
	url: `https://github.com/PostHog/posthog/pull/${n}`,
	createdAt: NOW,
	delivery: { status: 'pending' }
});

function context(
	over: Partial<DeliveryContext> & { settings?: Partial<DeliveryContext['settings']> } = {}
) {
	return {
		now: NOW,
		origin: 'https://app.hush-gh.com',
		hasChannel: true,
		appInFocus: false,
		appSeenAt: 0,
		state: { recentSends: [], lastDigestAt: 0 },
		lastPushOf: () => null,
		heldByAttention: () => false,
		urgent: () => false,
		tagOf: (itemId) => itemId,
		...over,
		settings: {
			pushRepeat: 'once',
			pushWhileOpen: false,
			pushUrgentNow: false,
			smartDecisions: true,
			quietHours: null,
			pushDigestMinutes: null,
			pushLimit: null,
			...over.settings
		}
	} satisfies DeliveryContext;
}

const createdAt = (at: number, ...alerts: StoredAlert[]) =>
	alerts.map((pending) => ({ ...pending, createdAt: at }));

function messages(alerts: StoredAlert[], ctx: DeliveryContext): Outgoing[] {
	const { next } = planDelivery(alerts, ctx);
	if (!next) return [];
	const left = alerts.filter((a) => !next.alertIds.includes(a.id));
	return [next, ...messages(left, ctx)];
}

const titles = (alerts: StoredAlert[], ctx: DeliveryContext) =>
	messages(alerts, ctx).map((m) => m.message.title);

describe('planDelivery', () => {
	it('sends up to three alerts one by one, and more as one digest', () => {
		const alerts = [1, 2, 3, 4].map((n) => alert(n));
		expect(titles(alerts.slice(0, 3), context())).toEqual(['Alert 1', 'Alert 2', 'Alert 3']);
		expect(titles(alerts, context())).toEqual(['4 alerts']);
	});

	it('skips alerts for muted or snoozed items, without a channel, or while Hush is open', () => {
		expect(planDelivery([alert(1)], context({ heldByAttention: () => true })).skip).toEqual([
			{ alertId: alert(1).id, reason: 'held' }
		]);
		expect(planDelivery([alert(1)], context({ hasChannel: false })).skip[0].reason).toBe(
			'no-channel'
		);
		expect(planDelivery([alert(1)], context({ appInFocus: true })).skip[0].reason).toBe('app-open');
		const whileOpen = context({ appInFocus: true, settings: { pushWhileOpen: true } });
		expect(titles([alert(1)], whileOpen)).toEqual(['Alert 1']);
	});

	it('does not buzz again for an item until you open Hush, unless a snooze ended', () => {
		const pushed = { pushedAt: NOW - MINUTE_MS, reason: 'review-requested' };
		const ctx = context({ lastPushOf: () => pushed });
		expect(planDelivery([alert(1)], ctx).skip[0].reason).toBe('repeat');
		expect(titles([alert(1, ['snooze-over'])], ctx)).toEqual(['Alert 1']);
		expect(titles([alert(1)], { ...ctx, appSeenAt: NOW })).toEqual(['Alert 1']);
	});

	it('waits during quiet hours, but urgent alerts wait too', () => {
		const quiet = { quietHours: { from: 0, to: 24 * 60 - 1, weekends: true, timeZone: 'UTC' } };
		const settings = { ...quiet, pushUrgentNow: true };
		const plan = planDelivery([alert(1)], context({ settings, urgent: () => true }));
		expect(plan.next).toBeNull();
		expect(plan.waitUntil).toBeGreaterThan(NOW);
	});

	it('sends what waited during quiet hours as one alert', () => {
		const quietHours = { from: 0, to: 60, weekends: false, timeZone: 'UTC' };
		const midnight = Date.UTC(2026, 8, 1);
		const waiting = createdAt(midnight + 30 * MINUTE_MS, alert(1), alert(2));
		const morning = context({ now: midnight + 61 * MINUTE_MS, settings: { quietHours } });
		expect(titles(waiting, morning)).toEqual(['2 alerts while quiet']);
		expect(titles(waiting.slice(0, 1), morning)).toEqual(['Alert 1']);
		const fresh = createdAt(midnight + 61 * MINUTE_MS, alert(3));
		expect(titles([...waiting, ...fresh], morning)).toEqual(['2 alerts while quiet', 'Alert 3']);
	});

	it('sends urgent alerts at once, also during a digest window or over the limit', () => {
		const urgentFirst = { pushUrgentNow: true, pushDigestMinutes: 30 };
		const state = { recentSends: [NOW - MINUTE_MS], lastDigestAt: NOW - MINUTE_MS };
		const urgent = (id: string) => id === 'PR_2';
		const inDigests = context({ settings: urgentFirst, state, urgent });
		expect(titles([alert(1), alert(2)], inDigests)).toEqual(['Alert 2']);
		expect(planDelivery([alert(1)], inDigests).waitUntil).toBe(NOW + 29 * MINUTE_MS);
		const pushLimit = { count: 1, minutes: 10 };
		const limited = context({ settings: { pushUrgentNow: true, pushLimit }, state, urgent });
		expect(titles([alert(1), alert(2)], limited)).toEqual(['Alert 2']);
	});

	it('sends one digest when the digest window is over', () => {
		const settings = { pushDigestMinutes: 30 };
		const state = { recentSends: [], lastDigestAt: NOW - 31 * MINUTE_MS };
		const waiting = createdAt(NOW - 5 * MINUTE_MS, alert(1), alert(2));
		expect(messages(waiting, context({ settings, state }))).toEqual([
			expect.objectContaining({ digest: true, alertIds: [alert(1).id, alert(2).id] })
		]);
	});

	it('starts a digest window with the first alert after a quiet time', () => {
		const settings = { pushDigestMinutes: 30 };
		const state = { recentSends: [], lastDigestAt: NOW - 3 * 60 * MINUTE_MS };
		const plan = planDelivery([alert(1)], context({ settings, state }));
		expect(plan.next).toBeNull();
		expect(plan.waitUntil).toBe(NOW + 30 * MINUTE_MS);
	});

	it('waits for room under the send limit', () => {
		const state = { recentSends: [NOW - 5 * MINUTE_MS, NOW - 2 * MINUTE_MS], lastDigestAt: 0 };
		const plan = (count: number) => {
			const settings = { pushLimit: { count, minutes: 10 } };
			return planDelivery([alert(1)], context({ settings, state }));
		};
		expect(plan(3).next).not.toBeNull();
		expect(plan(2)).toMatchObject({ next: null, waitUntil: NOW + 5 * MINUTE_MS });
		expect(plan(1)).toMatchObject({ next: null, waitUntil: NOW + 8 * MINUTE_MS });
	});

	it('sends what waited for the limit as one alert', () => {
		const settings = { pushLimit: { count: 1, minutes: 10 } };
		const state = { recentSends: [NOW - 11 * MINUTE_MS], lastDigestAt: 0 };
		const waiting = createdAt(NOW - 5 * MINUTE_MS, alert(1), alert(2));
		expect(titles(waiting, context({ settings, state }))).toEqual(['2 alerts']);
	});

	it('sends again when the older sends leave the limit window', () => {
		const settings = { pushLimit: { count: 2, minutes: 30 } };
		const state = { recentSends: [NOW - 40 * MINUTE_MS, NOW - MINUTE_MS], lastDigestAt: 0 };
		expect(titles([alert(1)], context({ settings, state }))).toEqual(['Alert 1']);
	});

	it('holds digest alerts until the digest interval is over', () => {
		const settings = { pushDigestMinutes: 30 };
		const early = planDelivery(
			[alert(1)],
			context({ settings, state: { recentSends: [], lastDigestAt: NOW - 20 * MINUTE_MS } })
		);
		expect(early.next).toBeNull();
		expect(early.waitUntil).toBe(NOW + 10 * MINUTE_MS);
		const due = context({
			settings,
			state: { recentSends: [], lastDigestAt: NOW - 30 * MINUTE_MS }
		});
		expect(titles(createdAt(NOW - MINUTE_MS, alert(1)), due)).toEqual(['Alert 1']);
	});

	it('holds a due digest until the limit has room again', () => {
		const settings = { pushDigestMinutes: 5, pushLimit: { count: 1, minutes: 60 } };
		const lastDigestAt = NOW - 10 * MINUTE_MS;
		const waiting = createdAt(NOW - 6 * MINUTE_MS, alert(1), alert(2));
		const full = planDelivery(
			waiting,
			context({ settings, state: { recentSends: [NOW - MINUTE_MS], lastDigestAt } })
		);
		expect(full.next).toBeNull();
		expect(full.waitUntil).toBe(NOW - MINUTE_MS + 60 * MINUTE_MS);
		const room = context({
			settings,
			state: { recentSends: [NOW - 61 * MINUTE_MS], lastDigestAt }
		});
		expect(messages(waiting, room)).toEqual([
			expect.objectContaining({ digest: true, alertIds: [alert(1).id, alert(2).id] })
		]);
	});
});

describe('historyEntryOf', () => {
	it('shows the pull request as it is now', () => {
		const now = facts(7, { title: 'A better title', author: 'octocat', authorAvatar: 'cat.png' });
		expect(historyEntryOf(alert(7), now)).toEqual({
			id: alert(7).id,
			sentAt: NOW,
			title: 'Alert 7',
			item: {
				repo: now.repo,
				number: 7,
				kind: 'pr',
				title: 'A better title',
				author: 'octocat',
				authorAvatar: 'cat.png'
			}
		});
	});

	it('keeps what the alert said when the pull request left your views', () => {
		expect(historyEntryOf(alert(7)).item).toEqual({
			repo: 'PostHog/posthog',
			number: 7,
			kind: 'pr',
			title: 'Change 7'
		});
	});
});
