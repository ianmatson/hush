const LAYERS_ABOVE_DIALOGS = '[data-suggest-menu], [data-sonner-toaster]';

export function keepOpenForLayersAbove(event: Event) {
	if (event.target instanceof Element && event.target.closest(LAYERS_ABOVE_DIALOGS))
		event.preventDefault();
}
