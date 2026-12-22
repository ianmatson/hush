<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';

	let { label, onclick }: { label: string; onclick: () => void } = $props();
</script>

<button
	type="button"
	class="flex h-11 w-full items-center gap-2.5 px-4 text-ui text-muted-foreground outline-none hover:bg-foreground/3 hover:text-foreground focus-visible:bg-foreground/3 focus-visible:text-foreground active:bg-foreground/5"
	{onclick}><Plus class="size-4 shrink-0" />{label}</button
>
