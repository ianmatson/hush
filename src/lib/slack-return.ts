import { toast } from 'svelte-sonner';
import { keys, queryClient } from '$lib/queries';
import { takeSearchParams } from '$lib/search-params';

const CONNECTED: Record<string, string> = {
	connected: 'Your alerts now come in Slack',
	'mentions-connected': 'Pull requests and issues now show their Slack messages'
};

export function greetReturnFromSlack() {
	const { slack, slack_error: error } = takeSearchParams('slack', 'slack_error');
	const connected = slack && CONNECTED[slack];
	if (!connected && !error) return;
	void queryClient.invalidateQueries({ queryKey: keys.slack });
	if (connected) toast.success(connected);
	if (error) toast.error(error);
}
