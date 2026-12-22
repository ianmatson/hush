import type { DashItem, Turn } from '$lib/shared/types';

export type Tone = 'strong' | 'muted' | 'new' | 'good' | 'bad' | 'warn' | 'done';

export const TONE_TEXT: Record<Tone, string> = {
	strong: 'text-foreground',
	muted: 'text-muted-foreground',
	new: 'text-signal-review',
	good: 'text-signal-merge',
	bad: 'text-signal-fail',
	warn: 'text-signal-warn',
	done: 'text-signal-reply'
};

export const TONE_FILL: Record<Tone, string> = {
	strong: 'bg-primary text-primary-foreground',
	muted: 'bg-muted text-muted-foreground',
	new: 'bg-signal-review/12 text-signal-review',
	good: 'bg-signal-merge/12 text-signal-merge',
	bad: 'bg-signal-fail/12 text-signal-fail',
	warn: 'bg-signal-warn/12 text-signal-warn',
	done: 'bg-signal-reply/12 text-signal-reply'
};

export const TURN_TONE: Record<Turn, Tone> = {
	you: 'strong',
	team: 'new',
	them: 'muted',
	none: 'muted'
};

const CLOSED_TONE: Record<Exclude<DashItem['state'], 'open'>, Tone> = {
	merged: 'done',
	closed: 'bad'
};

export const reasonTone = (i: Pick<DashItem, 'state' | 'turn'>): Tone =>
	i.state === 'open' ? TURN_TONE[i.turn] : CLOSED_TONE[i.state];
