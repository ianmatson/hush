import type { Component } from 'svelte';
import AlarmClock from '@lucide/svelte/icons/alarm-clock';
import BellOff from '@lucide/svelte/icons/bell-off';
import Check from '@lucide/svelte/icons/check';
import FileDiff from '@lucide/svelte/icons/file-diff';
import GitMergeConflict from '@lucide/svelte/icons/git-merge-conflict';
import GitPullRequestDraft from '@lucide/svelte/icons/git-pull-request-draft';
import Hourglass from '@lucide/svelte/icons/hourglass';
import Layers from '@lucide/svelte/icons/layers';
import MessagesSquare from '@lucide/svelte/icons/messages-square';
import Sprout from '@lucide/svelte/icons/sprout';
import UserRoundPlus from '@lucide/svelte/icons/user-round-plus';
import { ciBadge } from '$lib/ci-badge';
import { reasonTone } from '$lib/item-state';
import { newChanges, saidBy, type Fact as Subject } from '$lib/shared/badges';
import {
	EXTERNAL_CONTRIBUTOR_TEXT,
	externalContributor,
	type ExternalContributor
} from '$lib/shared/contributors';
import { snoozeLabel } from '$lib/shared/item-snooze';
import type { Change, DashItem } from '$lib/shared/types';
import { ago, since } from '$lib/time';
import type { Tone } from '$lib/tones';

export interface FactContent {
	label: string;
	tone: Tone;
	icon?: Component;
	tip?: string;
	isNew?: boolean;
}

export interface ItemFact extends FactContent {
	part: string;
}

export interface StackPlace {
	position: number;
	size: number;
}

export const ALWAYS_SHOWN = 'aside';

const MAX_CHANGES = 4;

const CHANGE_TONE: Record<NonNullable<Change['tone']> | 'none', Tone> = {
	good: 'good',
	bad: 'bad',
	none: 'new'
};

const REVIEW: Record<string, FactContent> = {
	APPROVED: { label: 'Approved', tone: 'good', icon: Check },
	CHANGES_REQUESTED: { label: 'Changes requested', tone: 'bad', icon: FileDiff }
};

const EXTERNAL: Record<ExternalContributor, Pick<FactContent, 'tone' | 'icon'>> = {
	'first-time': { tone: 'good', icon: Sprout },
	external: { tone: 'muted', icon: UserRoundPlus }
};

export const reasonFact = (i: DashItem): FactContent => ({
	label: i.turnReason,
	tone: reasonTone(i)
});

export const staleFact = (i: DashItem): FactContent | null =>
	i.stale ? { label: `Waiting ${since(i.waitingSince)}`, tone: 'warn', icon: Hourglass } : null;

const openThreads = (n: number) => `${n} open ${n === 1 ? 'thread' : 'threads'}`;

export function externalFact(
	association: string | null | undefined,
	authorIsBot: boolean
): FactContent | null {
	const who = externalContributor(association, authorIsBot);
	if (!who) return null;
	const { label, description } = EXTERNAL_CONTRIBUTOR_TEXT[who];
	return { label, tip: description, ...EXTERNAL[who] };
}

const FACTS: [part: string, of: (i: DashItem) => FactContent | null | undefined][] = [
	['ci', (i) => ciBadge(i.ci)],
	[
		'conflicts',
		(i) =>
			i.mergeable === 'CONFLICTING'
				? { label: 'Conflicts', tone: 'warn', icon: GitMergeConflict }
				: null
	],
	['review', (i) => REVIEW[i.reviewDecision ?? '']],
	[
		'threads',
		(i) =>
			i.openThreads
				? { label: openThreads(i.openThreads), tone: 'muted', icon: MessagesSquare }
				: null
	],
	['draft', (i) => (i.draft ? { label: 'Draft', tone: 'muted', icon: GitPullRequestDraft } : null)],
	['external', (i) => externalFact(i.authorAssociation, i.authorIsBot)]
];

export function putAsideFacts(i: DashItem): ItemFact[] {
	if (i.muted) return [{ part: ALWAYS_SHOWN, label: 'Muted', tone: 'muted', icon: BellOff }];
	if (!i.snooze) return [];
	return [{ part: ALWAYS_SHOWN, label: snoozeLabel(i.snooze), tone: 'muted', icon: AlarmClock }];
}

export const changeFact = (c: Change, seenAt?: number | null): ItemFact => ({
	part: 'changes',
	label: c.text,
	tone: CHANGE_TONE[c.tone ?? 'none'],
	tip: seenAt ? `Since you last looked, ${ago(seenAt)}` : 'Since you last looked',
	isNew: true
});

const shownElsewhereOnTheRow = (i: DashItem, c: Change) =>
	c.kind === 'labels' || (c.kind === 'ci' && !!ciBadge(i.ci));

export const changedSinceYouLooked = (i: DashItem, kind: Change['kind']) =>
	!!i.changes?.some((c) => c.kind === kind);

export function itemFacts(i: DashItem, stack?: StackPlace): ItemFact[] {
	const said = saidBy(i.turnReason);
	const changes = (i.changes ?? []).filter((c) => !shownElsewhereOnTheRow(i, c));
	return [
		...putAsideFacts(i),
		...newChanges(changes, said, [i.turnReason])
			.slice(0, MAX_CHANGES)
			.map((c) => changeFact(c, i.seenAt)),
		...FACTS.flatMap(([part, of]) => {
			const fact = said.has(part as Subject) ? null : of(i);
			return fact ? [{ part, ...fact }] : [];
		}),
		...(stack
			? [
					{
						part: 'stack',
						label: `${stack.position} of ${stack.size}`,
						tone: 'muted' as const,
						icon: Layers
					}
				]
			: [])
	];
}
