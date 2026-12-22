<script lang="ts">
	import { Button, type ButtonSize } from '$lib/components/ui/button';

	let {
		query,
		size = 'sm'
	}: { query: { isFetching: boolean; refetch: () => unknown }; size?: ButtonSize } = $props();
</script>

<Button variant="outline" {size} disabled={query.isFetching} onclick={() => query.refetch()}>
	{query.isFetching ? 'Trying…' : 'Try again'}
</Button>
