<script lang="ts">
	import { rise } from '$lib/motion';
	import { counted } from '$lib/shared/text';
	import Moon from '@lucide/svelte/icons/moon';
	import PushAlert from './push-alert.svelte';

	let { waited }: { waited: string[] } = $props();

	const MAX_LINES = 4;
</script>

<div
	class="phone w-72 rounded-[2.75rem] p-2.5"
	role="group"
	aria-label="A phone when quiet hours end"
>
	<div class="screen flex h-[31rem] flex-col items-center rounded-[2.125rem] px-3 pt-11 pb-2">
		<p class="text-ui font-medium opacity-85">Monday 5 October</p>
		<p class="text-7xl leading-none font-semibold tracking-tighter tabular-nums">7:00</p>
		<p class="mt-2.5 flex items-center gap-1.5 text-2xs opacity-75">
			<Moon class="size-3" />Quiet hours ended
		</p>
		<div class="mt-auto mb-9 w-full">
			{#if waited.length}
				<div transition:rise>
					<PushAlert
						title="{counted(waited.length, 'alert')} while quiet"
						body={waited.slice(-MAX_LINES)}
					/>
				</div>
			{/if}
		</div>
		<span class="h-1 w-24 rounded-full bg-current opacity-60"></span>
	</div>
</div>

<style>
	.phone {
		background: oklch(0.12 0.01 265);
		box-shadow:
			inset 0 0 0 1px oklch(1 0 0 / 0.12),
			0 40px 80px -30px rgb(0 0 0 / 0.7);
	}
	.screen {
		background:
			radial-gradient(120% 70% at 20% 0%, oklch(0.42 0.09 265 / 0.85), transparent 60%),
			radial-gradient(90% 60% at 100% 100%, oklch(0.38 0.1 150 / 0.6), transparent 60%),
			oklch(0.2 0.03 265);
		color: oklch(0.97 0 0);
	}
</style>
