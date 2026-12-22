import type { Component } from 'svelte';
import CircleCheck from '@lucide/svelte/icons/circle-check';
import CircleDot from '@lucide/svelte/icons/circle-dot';
import GitMerge from '@lucide/svelte/icons/git-merge';
import GitPullRequest from '@lucide/svelte/icons/git-pull-request';
import GitPullRequestClosed from '@lucide/svelte/icons/git-pull-request-closed';
import GitPullRequestDraft from '@lucide/svelte/icons/git-pull-request-draft';
import type { DashItem, DashKind } from '$lib/shared/types';
import { TURN_TONE, type Tone } from '$lib/tones';

export type ShownState = 'open' | 'draft' | 'merged' | 'closed';

export const STATE: Record<ShownState, { label: string; tone: Tone }> = {
	open: { label: 'Open', tone: 'good' },
	draft: { label: 'Draft', tone: 'muted' },
	merged: { label: 'Merged', tone: 'done' },
	closed: { label: 'Closed', tone: 'bad' }
};

export interface StateFacts {
	kind: DashKind;
	state: 'open' | 'closed' | 'merged';
	draft: boolean;
}

export const shownStateOf = (i: StateFacts): ShownState =>
	i.state === 'open' && i.draft ? 'draft' : i.state;

export const stateTone = (i: StateFacts): Tone =>
	i.kind === 'issue' && i.state === 'closed' ? 'done' : STATE[shownStateOf(i)].tone;

export const reasonTone = (i: StateFacts & Pick<DashItem, 'turn'>): Tone =>
	i.state === 'open' ? TURN_TONE[i.turn] : stateTone(i);

export function stateIcon(i: StateFacts): Component {
	const s = shownStateOf(i);
	if (i.kind === 'issue') return s === 'closed' ? CircleCheck : CircleDot;
	return s === 'merged'
		? GitMerge
		: s === 'closed'
			? GitPullRequestClosed
			: s === 'draft'
				? GitPullRequestDraft
				: GitPullRequest;
}

const LIGHT_LABEL_LUMA = 0.6;

export function labelInk(hex: string): string {
	const n = parseInt(hex, 16);
	const luma = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
	return luma > LIGHT_LABEL_LUMA ? '#1a1a1a' : '#fff';
}
