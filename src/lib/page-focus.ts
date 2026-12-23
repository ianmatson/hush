import { createSubscriber } from 'svelte/reactivity';
import { touchScreen } from './viewport';

const onFocusChange = createSubscriber((update) => {
	window.addEventListener('focus', update);
	window.addEventListener('blur', update);
	document.addEventListener('visibilitychange', update);
	return () => {
		window.removeEventListener('focus', update);
		window.removeEventListener('blur', update);
		document.removeEventListener('visibilitychange', update);
	};
});

export function pageIsInFrontOfYou(): boolean {
	onFocusChange();
	return touchScreen.current ? document.visibilityState === 'visible' : document.hasFocus();
}
