import { describe, expect, it } from 'vitest';
import {
	changesDuring,
	changesSince,
	snapshotOf,
	visitWith,
	type OpenItem,
	type Visit
} from './changes';
import type { SubjectFacts } from './subject';
import type { Change } from './types';

const facts = (over: Partial<SubjectFacts> = {}): SubjectFacts => ({
	id: 'n',
	kind: 'pr',
	repo: 'acme/web',
	number: 7,
	title: 'Fix login',
	url: 'https://github.com/acme/web/pull/7',
	author: 'alice',
	authorAvatar: null,
	authorIsBot: false,
	createdAt: '2026-09-01T00:00:00Z',
	updatedAt: '2026-09-02T00:00:00Z',
	state: 'open',
	draft: false,
	labels: [],
	assignees: [],
	comments: 2,
	commits: 3,
	lastComment: null,
	ci: 'PENDING',
	reviewDecision: 'REVIEW_REQUIRED',
	mergeable: 'MERGEABLE',
	additions: 1,
	deletions: 1,
	lastCommitAt: null,
	reviewRequests: [],
	requestEvents: [],
	myReview: null,
	latestReview: null,
	verdicts: [],
	openThreads: 0,
	...over
});
const texts = (before: SubjectFacts, now: SubjectFacts) =>
	changesSince(snapshotOf(before, 'ian'), now, 'ian').map((c) => c.text);

describe('since you looked', () => {
	it('lists what changed, most important first', () => {
		const now = facts({
			commits: 5,
			comments: 3,
			ci: 'FAILURE',
			verdicts: [{ by: 'bob', at: '2026-09-03T00:00:00Z', state: 'APPROVED' }],
			labels: [{ name: 'bug', color: 'f00' }]
		});
		expect(texts(facts(), now)).toEqual([
			'@bob approved',
			'+2 commits',
			'CI fails',
			'1 new comment',
			'+bug'
		]);
	});

	it('is empty when nothing changed, and leaves out your own review', () => {
		expect(texts(facts(), facts())).toEqual([]);
		const mine = facts({
			verdicts: [{ by: 'ian', at: '2026-09-03T00:00:00Z', state: 'APPROVED' }]
		});
		expect(texts(facts(), mine)).toEqual([]);
	});

	it('does not count commits from facts stored before the count existed', () => {
		expect(texts(facts({ commits: undefined }), facts({ commits: 37 }))).toEqual([]);
	});
});

describe('draft changes', () => {
	it('says when someone else’s PR is ready for review', () => {
		expect(texts(facts({ draft: true }), facts())).toContain('Ready for review');
	});
	it('says nothing when your own PR leaves draft (you did it)', () => {
		expect(texts(facts({ author: 'ian', draft: true }), facts({ author: 'ian' }))).not.toContain(
			'Ready for review'
		);
	});
});

describe('a visit', () => {
	const comments = (count: number): Change => ({
		kind: 'comments',
		text: count === 1 ? '1 new comment' : `${count} new comments`,
		tone: null,
		count
	});
	const ciRunning: Change = { kind: 'ci', text: 'CI running', tone: null };
	const ciFails: Change = { kind: 'ci', text: 'CI fails', tone: 'bad' };
	const merged: Change = { kind: 'state', text: 'Merged', tone: 'good' };
	const verdict = (reviewer: string, text: string): Change => ({
		kind: 'review',
		text: `@${reviewer} ${text}`,
		tone: null,
		reviewer
	});

	const item = (over: Partial<OpenItem> = {}): OpenItem => ({
		id: 'acme/web#7',
		revision: 1,
		unread: true,
		seenAt: 100,
		changes: [],
		...over
	});
	const after = (...items: OpenItem[]) =>
		items.reduce<Visit | null>((visit, now) => visitWith(now, visit), null)!;
	const shown = (...items: OpenItem[]) => changesDuring(after(...items));

	it('keeps the changes that it opened with after the item counts as read', () => {
		const opened = item({ changes: [ciRunning, comments(2)] });
		const visit = after(opened, item({ unread: false, seenAt: 200 }));
		expect(changesDuring(visit)).toEqual([ciRunning, comments(2)]);
		expect(visit.seenBefore).toBe(100);
	});

	it('adds what comes while the item is open, and counts it once', () => {
		const opened = item({ changes: [comments(2)] });
		const read = item({ unread: false, seenAt: 200 });
		const news = item({ revision: 2, seenAt: 200, changes: [comments(1)] });
		const more = item({ revision: 3, seenAt: 200, changes: [merged, comments(2)] });
		expect(shown(opened, read, news)).toEqual([comments(3)]);
		expect(shown(opened, read, news, more)).toEqual([merged, comments(4)]);
		expect(shown(opened, read, news, more, item({ revision: 3, seenAt: 300 }))).toEqual([
			merged,
			comments(4)
		]);
	});

	it('shows the latest state of what changed again, for each reviewer apart', () => {
		const opened = item({ changes: [verdict('alice', 'approved'), ciRunning] });
		const read = item({ unread: false, seenAt: 200 });
		const changed = (...now: Change[]) => item({ revision: 2, seenAt: 200, changes: now });
		expect(shown(opened, read, changed(ciFails, verdict('bob', 'approved')))).toEqual([
			verdict('alice', 'approved'),
			verdict('bob', 'approved'),
			ciFails
		]);
		expect(shown(opened, read, changed(verdict('alice', 'requested changes')))).toEqual([
			verdict('alice', 'requested changes'),
			ciRunning
		]);
	});

	it('drops a change that was taken back before you read it', () => {
		expect(shown(item({ changes: [ciRunning] }), item({ revision: 2 }))).toEqual([]);
	});

	it('starts again for another item, and when you mark the item as unread', () => {
		const opened = item({ changes: [comments(2)] });
		const read = item({ unread: false, seenAt: 200 });
		expect(shown(opened, item({ id: 'acme/web#8', changes: [ciFails] }))).toEqual([ciFails]);
		expect(shown(opened, read, item({ seenAt: null }), item({ changes: [comments(2)] }))).toEqual([
			comments(2)
		]);
	});
});
