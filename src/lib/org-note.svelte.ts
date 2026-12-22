import { orgsQuery, queryClient } from '$lib/queries';

/**
 * The orgs your GitHub sign-in can see. GitHub hides every org that has not approved Hush, with
 * no error or count, so Hush cannot find the missing ones: it shows what it sees, and you spot a
 * gap. After sign-in, a note shows the list once. "Don't show again" is a note for this browser
 * (localStorage), not a setting.
 */
const KEY = 'hush:org-note-off';

export const orgNote = $state({ open: false });

export function neverShowOrgNote() {
	orgNote.open = false;
	localStorage.setItem(KEY, '1');
}

/** Just signed in: show the note with the list, unless this browser said "Don't show again". */
export async function openOrgNote() {
	if (localStorage.getItem(KEY)) return;
	const access = await queryClient.fetchQuery(orgsQuery());
	orgNote.open = access.available;
}
