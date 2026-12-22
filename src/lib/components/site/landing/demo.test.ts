import { describe, expect, it } from 'vitest';
import { ghActions, type GhActionId } from '$lib/shared/actions';
import { groupByOptions } from '$lib/shared/grouping';
import { DEFAULT_SETTINGS } from '$lib/shared/settings';
import { mergeSettings, validateSettings } from '$lib/shared/settings-schema';
import { DEMO_SUBJECTS, DEMO_VIEWS, demoSubject } from './demo-data';
import { play } from './demo-acts';
import { itemOf, peekOf, type DemoSubject } from './demo-subject';
import { Demo } from './demo.svelte';
import { SETTINGS_SAMPLE } from './settings-sample';

const actionsFor = (s: DemoSubject) => ghActions(peekOf(s));

const afterEach = (s: DemoSubject) => actionsFor(s).map(({ id }) => play(id)(s, 'Nice'));

describe('the demo', () => {
	it('plays every action that it offers', () => {
		for (const s of DEMO_SUBJECTS)
			for (const after of afterEach(s)) expect(afterEach(after)).not.toContain(undefined);
	});

	it('shows each item once in every grouping of every view', () => {
		const demo = new Demo();
		for (const view of DEMO_VIEWS) {
			demo.open(view.id);
			const found = demo.population().map((i) => i.id);
			for (const { id: groupBy } of groupByOptions([], [], true)) {
				demo.changeView({ groupBy });
				expect(demo.order.map((i) => i.id).sort()).toEqual(found.toSorted());
			}
		}
	});

	it('lets you do what each item asks of you', () => {
		const asked: [number, GhActionId][] = [
			[20387, 'approve'],
			[20508, 'rerun'],
			[20510, 'merge']
		];
		for (const [number, action] of asked) {
			const offered = actionsFor(demoSubject(number)).find(({ id }) => id === action);
			expect(offered).toBeDefined();
			expect(offered?.blocked).toBeUndefined();
		}
	});

	it('asks nothing more of you after you approve', () => {
		const approved = play('approve')(demoSubject(20387), '');
		expect(itemOf(demoSubject(20387)).turn).toBe('you');
		expect(itemOf(approved).turn).not.toBe('you');
		expect(peekOf(approved).pr?.requested).toEqual([]);
	});

	it('shows a settings.json that Hush accepts', () => {
		const sample = JSON.parse(SETTINGS_SAMPLE);
		const settings = mergeSettings(DEFAULT_SETTINGS, sample);
		expect(validateSettings(settings, Object.keys(sample))).toBeNull();
	});
});
