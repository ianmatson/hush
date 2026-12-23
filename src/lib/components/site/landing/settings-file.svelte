<script lang="ts">
	import FileBraces from '@lucide/svelte/icons/file-braces';
	import { SETTINGS_SAMPLE } from './settings-sample';

	const PARTS = /("[^"]*":|"[^"]*"|\d+)/;

	const ink = (part: string) => {
		if (part.endsWith('":')) return 'text-foreground';
		return /^["\d]/.test(part) ? 'text-signal-review' : 'text-muted-foreground';
	};
</script>

<div class="rounded-2xl bg-surface text-left shadow-float" inert>
	<p class="flex items-center gap-2 border-b border-hairline px-4 py-2.5 text-xs font-medium">
		<FileBraces class="size-3.5 text-muted-foreground" />settings.json
	</p>
	<pre
		class="overflow-hidden px-4 py-3.5 font-mono text-2xs leading-[1.125rem]">{#each SETTINGS_SAMPLE.split(PARTS) as part, n (n)}<span
				class={ink(part)}>{part}</span
			>{/each}</pre>
</div>
