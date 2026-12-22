import type { ComposeIntent } from '$lib/shared/actions';

export const compose = $state<{ intent: ComposeIntent; requests: number }>({
	intent: 'comment',
	requests: 0
});

export function focusComposer(intent: ComposeIntent) {
	compose.intent = intent;
	compose.requests++;
}
