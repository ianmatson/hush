import { describe, expect, it } from 'vitest';
import { listTarget } from './list-target';
import type { DashItem } from './shared/types';

const row = (id: number, kind = 'pull') =>
	({
		id: `owner/repo#${id}`,
		url: `https://github.com/owner/repo/${kind}/${id}`
	}) as DashItem;

const first = row(1);
const second = row(2);
const issue = row(3, 'issues');
const outside = row(4);
const rows = [first, second, issue];
const itemOf = (id: string) => rows.find((r) => r.id === id);

describe('listTarget', () => {
	it('is the item in the peek, not the row under the cursor', () => {
		const target = listTarget(second, first, [], itemOf);
		expect(target.items).toEqual([second]);
		expect(target.itemInView).toBe(second);
		expect(target.urls).toEqual([second.url]);
	});

	it('is the selection when there is one, also with an open peek', () => {
		const target = listTarget(second, first, [first, issue], itemOf);
		expect(target.items).toEqual([first, issue]);
		expect(target.urls).toEqual([first.url, issue.url]);
		expect(target.itemInView).toBe(second);
	});

	it('finds an item of the peek that is not in the list', () => {
		expect(listTarget(issue, undefined, [], itemOf).items).toEqual([issue]);
	});

	it('has the link of an item outside your views, but nothing to snooze or mute', () => {
		const target = listTarget(outside, first, [], itemOf);
		expect(target.items).toEqual([]);
		expect(target.itemInView).toBeUndefined();
		expect(target.inView).toBe(outside);
		expect(target.urls).toEqual([outside.url]);
	});

	it('is the row under the cursor when the peek is closed', () => {
		const target = listTarget(null, first, [], itemOf);
		expect(target.items).toEqual([first]);
		expect(target.urls).toEqual([first.url]);
	});

	it('is nothing in an empty list', () => {
		const target = listTarget(null, undefined, [], itemOf);
		expect(target).toEqual({ inView: undefined, itemInView: undefined, items: [], urls: [] });
	});
});
