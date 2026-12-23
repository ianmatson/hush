import type { DiffLineKind } from '$lib/shared/diff';

export const DIFF_CELL = {
	number: 'w-px px-2 text-right align-top text-muted-foreground tabular-nums select-none',
	sign: 'w-4 text-center align-top text-muted-foreground select-none',
	code: 'pr-3 align-top wrap-anywhere whitespace-pre-wrap'
} as const;

interface DiffLineLook {
	sign: string;
	number: string;
	code: string;
	word: string;
}

export const DIFF_LINE_LOOK: Record<DiffLineKind, DiffLineLook> = {
	add: {
		sign: '+',
		number: 'bg-added-number',
		code: 'bg-added-line',
		word: 'bg-added-word'
	},
	del: {
		sign: '−',
		number: 'bg-deleted-number',
		code: 'bg-deleted-line',
		word: 'bg-deleted-word'
	},
	context: { sign: '', number: '', code: '', word: '' },
	note: { sign: '', number: '', code: 'text-muted-foreground italic', word: '' }
};
