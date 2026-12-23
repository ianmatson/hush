import { describe, expect, it } from 'vitest';
import {
	MAX_FIELD_CHANGES,
	canEditItemFields,
	validItemFieldChanges,
	withFieldChange,
	withFieldEdit,
	type FieldEdit
} from './item-fields';

describe('item field edits', () => {
	it.each([
		['ADMIN', true],
		['MAINTAIN', true],
		['WRITE', true],
		['TRIAGE', true],
		['READ', false],
		[null, false]
	])('lets %s edit labels and assignees: %s', (permission, allowed) => {
		expect(canEditItemFields(permission)).toBe(allowed);
	});

	it('keeps each value once', () => {
		expect(validItemFieldChanges('labels', ['bug', 'bug'], ['docs'])).toEqual({
			add: ['bug'],
			remove: ['docs']
		});
	});

	it.each([
		['labels', [], []],
		['labels', 'bug', []],
		['labels', [''], []],
		['labels', ['x'.repeat(51)], []],
		['labels', [], ['.']],
		['labels', [], ['..']],
		['labels', Array.from({ length: MAX_FIELD_CHANGES + 1 }, (_, i) => `l${i}`), []],
		['assignees', ['not a login'], []],
		['assignees', [], ['-dash']],
		['assignees', ['acme/core'], []],
		['reviewers', ['acme/'], []],
		['reviewers', ['../core'], []]
	] as const)('refuses %s change %j / %j', (field, add, remove) => {
		expect(validItemFieldChanges(field, add, remove)).toBeNull();
	});

	it('accepts people and org/team slugs as reviewers', () => {
		expect(validItemFieldChanges('reviewers', ['ada', 'acme/core-team'], [])).toEqual({
			add: ['ada', 'acme/core-team'],
			remove: []
		});
	});

	it('adds and removes values without case duplicates', () => {
		const labels = [{ name: 'Bug' }, { name: 'docs' }];
		expect(
			withFieldChange(labels, (l) => l.name, {
				add: [{ name: 'bug' }, { name: 'ui' }],
				remove: ['DOCS']
			})
		).toEqual([{ name: 'Bug' }, { name: 'ui' }]);
	});
});

describe('label, assignee, and reviewer edits', () => {
	const fetched = {
		labels: [{ name: 'bug', color: 'd73a4a' }],
		assignees: [{ login: 'ada', avatar: null, bot: false }]
	};
	const ui = { name: 'ui', color: 'ededed' };
	const bob = { login: 'bob', avatar: null, bot: false };

	it('shows the edits on top of an older read, in the order they were made', () => {
		const edits: FieldEdit[] = [
			{ field: 'labels', on: true, label: ui },
			{ field: 'labels', on: false, label: ui },
			{ field: 'labels', on: false, label: { name: 'bug', color: '' } },
			{ field: 'assignees', on: true, person: bob }
		];
		const shown = edits.reduce(withFieldEdit, fetched);
		expect(shown.labels).toEqual([]);
		expect(shown.assignees.map((a) => a.login)).toEqual(['ada', 'bob']);
	});

	it('keeps an edit that a newer read already shows only once', () => {
		const read = { ...fetched, labels: [...fetched.labels, ui] };
		expect(withFieldEdit(read, { field: 'labels', on: true, label: ui }).labels).toEqual(
			read.labels
		);
	});

	it('shows review requests on a PR and leaves an issue alone', () => {
		const core = { name: 'Core', team: true, slug: 'acme/core', avatar: null };
		const ada = { name: 'ada', team: false, slug: null, avatar: null };
		const pr = { ...fetched, pr: { requested: [core] } };
		const requestAda: FieldEdit = { field: 'reviewers', on: true, reviewer: ada };
		const dropCore: FieldEdit = { field: 'reviewers', on: false, reviewer: core };
		expect([requestAda, dropCore].reduce(withFieldEdit, pr).pr.requested).toEqual([ada]);
		expect(withFieldEdit(fetched, requestAda)).toEqual(fetched);
	});
});
