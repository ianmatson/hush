<script lang="ts">
	import { chordOf } from '$lib/shared/keymap';

	let {
		onkey,
		onremove,
		oncancel
	}: { onkey: (chord: string) => void; onremove: () => void; oncancel: () => void } = $props();

	function takeKey(e: KeyboardEvent) {
		e.preventDefault();
		e.stopImmediatePropagation();
		const chord = chordOf(e);
		if (chord === 'Escape') oncancel();
		else if (chord === 'Backspace') onremove();
		else if (chord) onkey(chord);
	}
</script>

<svelte:window onkeydowncapture={takeKey} onpointerdowncapture={oncancel} />

<span
	role="status"
	class="animate-pulse rounded-md bg-signal-review/12 px-2 py-1 text-xs text-signal-review"
	>Press a key</span
>
