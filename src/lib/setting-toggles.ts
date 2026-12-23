import type { Settings } from '$lib/shared/types';
import { PUSH_FACTS, type PushFact } from '$lib/shared/push-facts';
import { lowerFirstWord } from '$lib/shared/text';
import { saveSettings, togglePushFact } from '$lib/save-settings';

type BooleanKeys<T> = { [K in keyof T]: T[K] extends boolean ? K : never }[keyof T];

export interface SettingToggle {
	key: string;
	label: string;
	keywords: string[];
	isOn: (s: Settings) => boolean;
	save: (on: boolean, message: string) => Promise<boolean>;
}

function topLevel(key: BooleanKeys<Settings>, label: string, keywords: string): SettingToggle {
	return {
		key,
		label,
		keywords: keywords.split(' '),
		isOn: (s) => s[key],
		save: (on, message) => saveSettings({ [key]: on }, message)
	};
}

function pushFact(f: { id: PushFact; label: string }): SettingToggle {
	return {
		key: `pushFacts.${f.id}`,
		label: `Alert when ${lowerFirstWord(f.label)}`,
		keywords: ['push', 'notifications', 'alerts', ...f.id.split('-')],
		isOn: (s) => s.pushFacts.includes(f.id),
		save: (on, message) => togglePushFact(f.id, on, message)
	};
}

export const SETTING_TOGGLES: SettingToggle[] = [
	topLevel('smartDecisions', 'Let Jev decide', 'smart decisions ai comments categories'),
	topLevel('pushUrgentNow', 'Alert about blockers at once', 'push urgent digest pace'),
	topLevel('pushWhileOpen', 'Alert also while you use Hush', 'push notifications open'),
	...PUSH_FACTS.map(pushFact)
];
