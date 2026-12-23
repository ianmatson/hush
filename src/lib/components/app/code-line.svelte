<script lang="ts">
	import { markedParts, type TextRange } from '$lib/changed-words';
	import { DIFF_LINE_LOOK } from '$lib/diff-styles';
	import type { HighlightedToken } from '$lib/highlight';
	import type { DiffLine } from '$lib/shared/diff';
	import { cn } from '$lib/utils';

	let {
		line,
		tokens,
		changed = []
	}: { line: DiffLine; tokens?: HighlightedToken[]; changed?: TextRange[] } = $props();

	const colored = $derived(
		tokens?.length ? tokens : [{ content: line.text, color: undefined, italic: false }]
	);
	const parts = $derived(markedParts(colored, changed));
</script>

{#snippet code(pieces: HighlightedToken[])}{#each pieces as { content, color, italic }, k (k)}<span
			style:color
			class={italic ? 'italic' : undefined}>{content}</span
		>{/each}{/snippet}

{#each parts as part, p (p)}{#if part.changed}<mark
			class={cn('rounded-[3px] box-decoration-clone text-inherit', DIFF_LINE_LOOK[line.kind].word)}
			>{@render code(part.tokens)}</mark
		>{:else}{@render code(part.tokens)}{/if}{/each}
