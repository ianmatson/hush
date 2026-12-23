import { tick } from 'svelte';
import {
	setMode as saveMode,
	setTheme as saveTheme,
	theme as savedTheme,
	userPrefersMode,
	type UserPrefersMode
} from 'mode-watcher';
import { THEMES, type ThemeSwatch } from '$lib/themes/list';
import { undoable } from '$lib/undo.svelte';

/**
 * Color themes (shadcn themes from tweakcn, see scripts/build-themes.mjs). A theme is independent
 * of light and dark mode: each one has both. mode-watcher saves it per browser, like the mode;
 * app.html applies it before the first paint, so the page does not flash in the default colors.
 */
const DEFAULT_THEME = 'default';

const DEFAULT: { id: string; label: string; light: ThemeSwatch; dark: ThemeSwatch } = {
	id: DEFAULT_THEME,
	label: 'Hush',
	light: {
		bg: 'oklch(1 0 0)',
		fg: 'oklch(0.145 0 0)',
		primary: 'oklch(0.205 0 0)',
		accent: 'oklch(0.97 0 0)',
		muted: 'oklch(0.97 0 0)'
	},
	dark: {
		bg: 'oklch(0.145 0 0)',
		fg: 'oklch(0.985 0 0)',
		primary: 'oklch(0.922 0 0)',
		accent: 'oklch(0.269 0 0)',
		muted: 'oklch(0.269 0 0)'
	}
};

export const ALL_THEMES = [DEFAULT, ...THEMES];

/** The current theme id. mode-watcher stores it and sets `data-theme` on <html>. */
export const theme = {
	get current() {
		return savedTheme.current || DEFAULT_THEME;
	}
};

export type Mode = UserPrefersMode['current'];

function crossFade(change: () => void) {
	if (!document.startViewTransition) return change();
	document.startViewTransition(() => {
		change();
		return tick();
	});
}

function restyle<Style>(save: (style: Style) => void, before: Style, next: Style) {
	undoable(() => crossFade(() => save(before)));
	crossFade(() => save(next));
}

export const setMode = (mode: Mode) => restyle(saveMode, userPrefersMode.current, mode);

/** An empty theme means the default colors (no data-theme match). */
export const setTheme = (id: string) =>
	restyle(saveTheme, savedTheme.current ?? '', id === DEFAULT_THEME ? '' : id);
