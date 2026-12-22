import { redirect } from '@sveltejs/kit';
import { SETTINGS_PAGES } from '$lib/shared/settings-schema';
import { roomForSidebar } from '$lib/viewport';

export const load = () => {
	if (roomForSidebar.current) redirect(307, SETTINGS_PAGES.appearance.href);
};
