import { createQuery, keepPreviousData } from '@tanstack/svelte-query';
import { toast } from 'svelte-sonner';
import { editItemField, pendingFieldEdits, type NewFieldEdit } from '$lib/item-field-sync.svelte';
import { fieldOptionsQuery } from '$lib/queries';
import {
	canEditItemFields,
	isTeamReviewer,
	reviewerKey,
	withPendingEdits,
	type FieldOption,
	type ItemField
} from '$lib/shared/item-fields';
import { sameLogin } from '$lib/shared/logins';
import type { PeekDTO } from '$lib/shared/types';

const SEARCH_PAUSE_MS = 200;

export const shownFields = (p: PeekDTO) => withPendingEdits(p, pendingFieldEdits(p.repo, p.number));

export const canEditFields = (p: PeekDTO) => canEditItemFields(p.can.permission);

function chosenOptions(p: PeekDTO, field: ItemField): FieldOption[] {
	const shown = shownFields(p);
	switch (field) {
		case 'labels':
			return shown.labels.map((l) => ({ value: l.name, color: l.color }));
		case 'assignees':
			return shown.assignees.map((a) => ({ value: a.login, avatar: a.avatar }));
		case 'reviewers':
			return (shown.pr?.requested ?? []).map((r) => ({ value: reviewerKey(r), avatar: r.avatar }));
	}
}

function pendingEdit(field: ItemField, option: FieldOption, on: boolean): NewFieldEdit {
	switch (field) {
		case 'labels':
			return { field, on, label: { name: option.value, color: option.color ?? '' } };
		case 'assignees':
			return {
				field,
				on,
				person: { login: option.value, avatar: option.avatar ?? null, bot: false }
			};
		case 'reviewers': {
			const team = isTeamReviewer(option.value);
			return {
				field,
				on,
				reviewer: {
					name: team ? (option.detail ?? option.value) : option.value,
					team,
					slug: team ? option.value : null,
					avatar: option.avatar ?? null
				}
			};
		}
	}
}

export function itemFieldEditor(item: () => PeekDTO, field: ItemField) {
	let open = $state(false);
	let search = $state('');
	let term = $state('');

	$effect(() => {
		const next = search.trim();
		const timer = setTimeout(() => (term = next), SEARCH_PAUSE_MS);
		return () => clearTimeout(timer);
	});

	const query = createQuery(() => ({
		...fieldOptionsQuery(field, item().repo, term),
		enabled: open,
		placeholderData: keepPreviousData
	}));

	const options = $derived(
		field === 'reviewers'
			? (query.data ?? []).filter(
					(o) => isTeamReviewer(o.value) || !sameLogin(o.value, item().author.login)
				)
			: (query.data ?? [])
	);
	const chosen = $derived(chosenOptions(item(), field));

	async function toggle(option: FieldOption, on: boolean) {
		const p = item();
		try {
			await editItemField(p.repo, p.number, pendingEdit(field, option, on));
		} catch (err) {
			toast.error((err as Error).message);
		}
	}

	return {
		get open() {
			return open;
		},
		set open(next: boolean) {
			open = next;
		},
		get search() {
			return search;
		},
		set search(next: string) {
			search = next;
		},
		get options() {
			return options;
		},
		get chosen() {
			return chosen;
		},
		get loading() {
			return query.isFetching;
		},
		get error() {
			return query.error?.message ?? null;
		},
		toggle
	};
}
