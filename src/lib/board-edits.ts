import { api } from '$lib/api';
import { pendingChanges } from '$lib/pending-changes';
import { keys, queryClient, refetchLists } from '$lib/queries';
import type { ItemRef } from '$lib/shared/item-page';
import type { ProjectItemDTO } from '$lib/shared/projects';

function refreshBoards({ repo, number }: ItemRef) {
	refetchLists();
	return queryClient.refetchQueries({ queryKey: keys.projects(repo, number) });
}

const edits = pendingChanges<ProjectItemDTO[]>(refreshBoards);

export const shownBoardItems = edits.over;

export function setBoardStatus(
	subject: ItemRef,
	{ id, project }: ProjectItemDTO,
	fieldId: string,
	optionId: string | null
) {
	const withStatus = (item: ProjectItemDTO): ProjectItemDTO =>
		item.id === id && item.status ? { ...item, status: { ...item.status, optionId } } : item;
	return edits.showFirst(
		subject,
		(items) => items.map(withStatus),
		() =>
			api.editProject({ action: 'status', projectId: project.id, itemId: id, fieldId, optionId })
	);
}

export async function addToBoard(subject: ItemRef, projectId: string, contentId: string) {
	await api.editProject({ action: 'add', projectId, contentId });
	await refreshBoards(subject);
}

export const removeFromBoard = (subject: ItemRef, { id, project }: ProjectItemDTO) =>
	edits.showFirst(
		subject,
		(items) => items.filter((item) => item.id !== id),
		() => api.editProject({ action: 'remove', projectId: project.id, itemId: id })
	);
