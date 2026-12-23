import { api } from '$lib/api';
import { pendingChanges } from '$lib/pending-changes';
import { keys, queryClient, refetchLists } from '$lib/queries';
import { fieldEditValue, withFieldEdit, type FieldEdit } from '$lib/shared/item-fields';
import type { ItemRef } from '$lib/shared/item-page';
import type { PeekDTO } from '$lib/shared/types';

const fieldEdits = pendingChanges<PeekDTO>(({ repo, number }) => {
	refetchLists();
	return queryClient.refetchQueries({ queryKey: keys.peek(repo, number) });
});

export const shownFields = (p: PeekDTO) => fieldEdits.over(p, p);

export function editItemField({ repo, number }: ItemRef, edit: FieldEdit) {
	const value = fieldEditValue(edit);
	const change = edit.on ? { add: [value], remove: [] } : { add: [], remove: [value] };
	return fieldEdits.showFirst(
		{ repo, number },
		(p) => withFieldEdit(p, edit),
		() => api.editItemField({ repo, number, field: edit.field, ...change })
	);
}
