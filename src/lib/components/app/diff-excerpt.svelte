<script lang="ts">
	import { changedWordsIn } from '$lib/changed-words';
	import { highlightHunks, type HighlightedToken } from '$lib/highlight';
	import { DIFF_CELL, DIFF_LINE_LOOK } from '$lib/diff-styles';
	import { languageForPath, type DiffLine } from '$lib/shared/diff';
	import { cn } from '$lib/utils';
	import CodeLine from './code-line.svelte';

	let {
		lines,
		path,
		class: className
	}: { lines: DiffLine[]; path?: string; class?: string } = $props();

	const language = $derived(path ? languageForPath(path) : null);
	let highlighted = $state.raw<{ lines: DiffLine[]; tokens: HighlightedToken[][] } | null>(null);
	const tokens = $derived(highlighted?.lines === lines ? highlighted.tokens : null);
	const changed = $derived(changedWordsIn({ lines }));

	$effect(() => {
		const forLines = lines;
		const forLanguage = language;
		if (!forLanguage || !forLines.length) return;
		let current = true;
		void highlightHunks([{ lines: $state.snapshot(forLines) }], forLanguage)
			.then((result) => {
				if (current && result?.[0]) highlighted = { lines: forLines, tokens: result[0] };
			})
			.catch(() => {});
		return () => {
			current = false;
		};
	});
</script>

<div class={cn('overflow-hidden font-mono text-xs leading-5', className)}>
	<table class="w-full border-collapse">
		<tbody>
			{#each lines as line, l (l)}
				{@const look = DIFF_LINE_LOOK[line.kind]}
				<tr>
					<td class={cn(DIFF_CELL.number, look.number)}>{line.oldLine ?? ''}</td>
					<td class={cn(DIFF_CELL.number, look.number)}>{line.newLine ?? ''}</td>
					<td class={cn(DIFF_CELL.sign, look.code)}>{look.sign}</td>
					<td class={cn(DIFF_CELL.code, look.code)}
						><CodeLine {line} tokens={tokens?.[l]} changed={changed.get(l)} /></td
					>
				</tr>
			{/each}
		</tbody>
	</table>
</div>
