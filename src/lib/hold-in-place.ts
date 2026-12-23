const topOf = (element: Element) => element.getBoundingClientRect().top;

export function holdInPlace(element: Element | null, change: () => void) {
	if (!element) return change();
	const top = topOf(element);
	change();
	window.scrollBy(0, topOf(element) - top);
}
