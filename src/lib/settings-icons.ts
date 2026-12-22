import type { Component } from 'svelte';
import Bell from '@lucide/svelte/icons/bell';
import Braces from '@lucide/svelte/icons/braces';
import CircleUser from '@lucide/svelte/icons/circle-user';
import Command from '@lucide/svelte/icons/command';
import LayoutList from '@lucide/svelte/icons/layout-list';
import Palette from '@lucide/svelte/icons/palette';
import Shapes from '@lucide/svelte/icons/shapes';
import type { SettingsPageId } from '$lib/shared/settings-schema';

export const SETTINGS_ICONS: Record<SettingsPageId, Component> = {
	appearance: Palette,
	views: LayoutList,
	categories: Shapes,
	notifications: Bell,
	shortcuts: Command,
	account: CircleUser,
	json: Braces
};
