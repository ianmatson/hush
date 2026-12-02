import { createQuery, keepPreviousData } from '@tanstack/svelte-query';
import { toast } from 'svelte-sonner';
import type { FieldOption } from '$lib/components/app/item-field-picker.svelte';
import { editItemField, pendingFieldEdits, type NewFieldEdit } from '$lib/item-field-sync.svelte';
import { assignableUsersQuery, repoLabelsQuery, reviewerCandidatesQuery } from '$lib/queries';
import {
	canEditItemFields,
	isTeamReviewer,
	reviewerKey,
	withPendingEdits,
	type ItemField
} from '$lib/shared/item-fields';
import { sameLogin } from '$lib/shared/logins';
import type { PeekDTO } from '$lib/shared/types';

const SEARCH_PAUSE_MS = 200;

export const shownFields = (p: PeekDTO) => withPendingEdits(p, pendingFieldEdits(p.repo, p.number));

export const canEditFields = (p: PeekDTO) => canEditItemFields(p.can.permission);

export function itemFieldEditor(item: () => PeekDTO, field: ItemField) {
	let open = $state(false);
	let search = $state('');
	let term = $state('');

	$effect(() => {
		const next = search.trim();
		const timer = setTimeout(() => (term = next), SEARCH_PAUSE_MS);
		return () => clearTimeout(timer);
	});

	const labels = createQuery(() => ({
		...repoLabelsQuery(item().repo, term),
		enabled: open && field === 'labels',
		placeholderData: keepPreviousData
	}));
	const users = createQuery(() => ({
		...assignableUsersQuery(item().repo, term),
		enabled: open && field === 'assignees',
		placeholderData: keepPreviousData
	}));
	const reviewers = createQuery(() => ({
		...reviewerCandidatesQuery(item().repo, term),
		enabled: open && field === 'reviewers',
		placeholderData: keepPreviousData
	}));
	const query = $derived(field === 'labels' ? labels : field === 'assignees' ? users : reviewers);

	const options = $derived.by<FieldOption[]>(() => {
		switch (field) {
			case 'labels':
				return (labels.data ?? []).map((l) => ({
					value: l.name,
					label: l.name,
					detail: l.description,
					color: l.color
				}));
			case 'assignees':
				return (users.data ?? []).map((u) => ({
					value: u.login,
					label: u.login,
					detail: u.name,
					avatar: u.avatar
				}));
			case 'reviewers':
				return (reviewers.data ?? [])
					.filter((r) => r.team || !sameLogin(r.value, item().author.login))
					.map((r) => ({ value: r.value, label: r.value, detail: r.name, avatar: r.avatar }));
		}
	});
	const chosen = $derived.by<FieldOption[]>(() => {
		const shown = shownFields(item());
		switch (field) {
			case 'labels':
				return shown.labels.map((l) => ({ value: l.name, label: l.name, color: l.color }));
			case 'assignees':
				return shown.assignees.map((a) => ({ value: a.login, label: a.login, avatar: a.avatar }));
			case 'reviewers':
				return (shown.pr?.requested ?? []).map((r) => ({
					value: reviewerKey(r),
					label: reviewerKey(r),
					avatar: r.avatar
				}));
		}
	});

	function pendingEdit(option: FieldOption, on: boolean): NewFieldEdit {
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

	async function toggle(option: FieldOption, on: boolean) {
		const p = item();
		try {
			await editItemField(p.repo, p.number, pendingEdit(option, on));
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
