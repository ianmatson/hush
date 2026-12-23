const LAYERS_ABOVE_DIALOGS = '[data-suggest-menu], [data-sonner-toaster]';
const OPEN_MENU = '[data-bits-floating-content-wrapper] > [data-state="open"]';

export function keepOpenForLayersAbove(event: Event) {
	if (event.target instanceof Element && event.target.closest(LAYERS_ABOVE_DIALOGS))
		event.preventDefault();
}

export function closeOpenMenu() {
	if (document.querySelector(OPEN_MENU))
		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
}
