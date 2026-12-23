import { toast } from 'svelte-sonner';
import MessageSquareCheck from '@lucide/svelte/icons/message-square-check';
import { focusComposer } from '$lib/compose.svelte';
import { ghActionIcon } from '$lib/gh-action-icons';
import type { KeyHandlers } from '$lib/keys.svelte';
import type { MenuEntry } from '$lib/menu';
import {
	GH_ACTIONS,
	MERGE_LABEL,
	ghActions,
	type ComposeIntent,
	type GhActionGroup,
	type GhActionId,
	type GhActionState
} from '$lib/shared/actions';
import type { MergeMethod, PeekDTO } from '$lib/shared/types';

const GROUPS: GhActionGroup[] = ['review', 'merge', 'state'];

export type RunGhAction = (id: GhActionId) => void;

export const ghActionLabel = (id: GhActionId, method: MergeMethod) =>
	id === 'merge' ? MERGE_LABEL[method] : GH_ACTIONS[id].label;

export const ghActionVerb = (id: GhActionId) => GH_ACTIONS[id].label.split(' ')[0];

const startsWithText = (id: GhActionId): id is ComposeIntent => GH_ACTIONS[id].body === 'required';

const asksForMore = (id: GhActionId) => GH_ACTIONS[id].confirm || startsWithText(id);

export function ghActionRunner({
	states,
	running,
	confirm,
	send
}: {
	states: () => GhActionState[];
	running: () => GhActionId | null;
	confirm: () => void;
	send: RunGhAction;
}): RunGhAction {
	return (id) => {
		const state = states().find((s) => s.id === id);
		if (!state || running()) return;
		if (state.blocked) toast.error(state.blocked);
		else if (startsWithText(id)) focusComposer(id);
		else if (GH_ACTIONS[id].confirm) confirm();
		else send(id);
	};
}

export const ghActionKeys = (states: GhActionState[], run: RunGhAction): KeyHandlers =>
	Object.fromEntries(
		states.flatMap(({ id }) => {
			const { command } = GH_ACTIONS[id];
			return command ? [[command, () => run(id)]] : [];
		})
	);

export function ghActionGroups(p: PeekDTO, method: MergeMethod, run: RunGhAction): MenuEntry[][] {
	const entry = ({ id, blocked }: GhActionState): MenuEntry => ({
		type: 'item',
		key: id,
		label: `${ghActionLabel(id, method)}${asksForMore(id) ? '…' : ''}`,
		icon: ghActionIcon(id, p.kind),
		blocked,
		command: GH_ACTIONS[id].command,
		run: () => run(id)
	});
	const approveWithComment: MenuEntry = {
		type: 'item',
		key: 'approve-with-comment',
		label: 'Approve with a comment…',
		icon: MessageSquareCheck,
		run: () => focusComposer('approve')
	};
	const inReach = ghActions(p).filter((s) => !s.outOfReach);
	return GROUPS.map((group) =>
		inReach
			.filter(({ id }) => GH_ACTIONS[id].group === group)
			.flatMap((s) =>
				s.id === 'approve' && !s.blocked ? [entry(s), approveWithComment] : [entry(s)]
			)
	);
}
