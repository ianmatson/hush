import type { PeekDTO, PeekPerson, RequestedReviewer } from './types';

export type ItemField = 'labels' | 'assignees' | 'reviewers';

export interface RepoLabel {
	name: string;
	color: string;
	description: string | null;
}

export interface AssignableUser {
	login: string;
	name: string | null;
	avatar: string | null;
}

export interface ReviewerCandidate {
	value: string;
	name: string | null;
	avatar: string | null;
}

export interface FieldOption {
	value: string;
	detail?: string | null;
	color?: string;
	avatar?: string | null;
}

export interface ItemFieldEdit {
	repo: string;
	number: number;
	field: ItemField;
	add: string[];
	remove: string[];
}

export const MAX_ASSIGNEES = 10;
export const MAX_LABEL_NAME = 50;
export const MAX_FIELD_CHANGES = 20;
export const FIELD_SEARCH_MAX = 100;

const TRIAGE_PERMISSIONS = new Set(['ADMIN', 'MAINTAIN', 'WRITE', 'TRIAGE']);

export const canEditItemFields = (permission: string | null | undefined): boolean =>
	!!permission && TRIAGE_PERMISSIONS.has(permission);

const PATH_DOT_SEGMENTS = new Set(['.', '..']);

const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const TEAM_SLUG = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

export const isTeamReviewer = (value: string) => value.includes('/');
export const reviewerKey = (r: RequestedReviewer) => r.slug ?? r.name;

const validValue: Record<ItemField, (value: unknown) => value is string> = {
	labels: (value): value is string =>
		typeof value === 'string' &&
		!!value.trim() &&
		value.length <= MAX_LABEL_NAME &&
		!PATH_DOT_SEGMENTS.has(value),
	assignees: (value): value is string => typeof value === 'string' && LOGIN.test(value),
	reviewers: (value): value is string =>
		typeof value === 'string' && (LOGIN.test(value) || TEAM_SLUG.test(value))
};

export const isItemField = (value: unknown): value is ItemField =>
	value === 'labels' || value === 'assignees' || value === 'reviewers';

export function validItemFieldChanges(
	field: ItemField,
	add: unknown,
	remove: unknown
): { add: string[]; remove: string[] } | null {
	if (!Array.isArray(add) || !Array.isArray(remove)) return null;
	if (!add.length && !remove.length) return null;
	if (add.length + remove.length > MAX_FIELD_CHANGES) return null;
	if (![...add, ...remove].every(validValue[field])) return null;
	return { add: [...new Set(add as string[])], remove: [...new Set(remove as string[])] };
}

export function withFieldChange<T>(
	current: T[],
	key: (value: T) => string,
	change: { add: T[]; remove: string[] }
): T[] {
	const removed = new Set(change.remove.map((name) => name.toLowerCase()));
	const kept = current.filter((value) => !removed.has(key(value).toLowerCase()));
	const present = new Set(kept.map((value) => key(value).toLowerCase()));
	return [...kept, ...change.add.filter((value) => !present.has(key(value).toLowerCase()))];
}

export type PendingFieldEdit = { id: number; on: boolean } & (
	| { field: 'labels'; label: PeekDTO['labels'][number] }
	| { field: 'assignees'; person: PeekPerson }
	| { field: 'reviewers'; reviewer: RequestedReviewer }
);

export const pendingEditValue = (edit: PendingFieldEdit): string =>
	edit.field === 'labels'
		? edit.label.name
		: edit.field === 'assignees'
			? edit.person.login
			: reviewerKey(edit.reviewer);

type EditableFields = Pick<PeekDTO, 'labels' | 'assignees'> & {
	pr?: { requested: RequestedReviewer[] };
};

function withPendingEdit<T extends EditableFields>(shown: T, edit: PendingFieldEdit): T {
	const remove = edit.on ? [] : [pendingEditValue(edit)];
	switch (edit.field) {
		case 'labels':
			return {
				...shown,
				labels: withFieldChange(shown.labels, (l) => l.name, {
					add: edit.on ? [edit.label] : [],
					remove
				})
			};
		case 'assignees':
			return {
				...shown,
				assignees: withFieldChange(shown.assignees, (a) => a.login, {
					add: edit.on ? [edit.person] : [],
					remove
				})
			};
		case 'reviewers':
			if (!shown.pr) return shown;
			return {
				...shown,
				pr: {
					...shown.pr,
					requested: withFieldChange(shown.pr.requested, reviewerKey, {
						add: edit.on ? [edit.reviewer] : [],
						remove
					})
				}
			};
	}
}

export const withPendingEdits = <T extends EditableFields>(
	fields: T,
	edits: PendingFieldEdit[]
): T => edits.reduce(withPendingEdit, fields);
