import type { Component } from 'svelte';
import Check from '@lucide/svelte/icons/check';
import FileDiff from '@lucide/svelte/icons/file-diff';
import type { PeekEntry } from '$lib/shared/types';
import type { Tone } from '$lib/tones';

export interface Verdict {
	verb: string;
	tone: Tone;
	icon?: Component;
}

const VERDICT: Record<NonNullable<PeekEntry['state']>, Verdict> = {
	APPROVED: { verb: 'approved', tone: 'good', icon: Check },
	CHANGES_REQUESTED: { verb: 'requested changes', tone: 'bad', icon: FileDiff },
	COMMENTED: { verb: 'reviewed', tone: 'muted' },
	DISMISSED: { verb: 'review dismissed', tone: 'muted' },
	PENDING: { verb: 'review pending', tone: 'muted' }
};

export const verdictOf = (state: string | null | undefined): Verdict =>
	VERDICT[state as keyof typeof VERDICT] ?? VERDICT.COMMENTED;
