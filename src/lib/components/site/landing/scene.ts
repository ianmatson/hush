import { prefersReducedMotion } from 'svelte/motion';

export type Beat = [atMs: number, act: () => void];

const HALF_IN_VIEW = 0.5;
const KEYSTROKE_MS = 45;

export function playOnce(beats: Beat[]) {
	return (stage: Element) => {
		const timers: ReturnType<typeof setTimeout>[] = [];
		const seen = new IntersectionObserver(
			([{ isIntersecting }]) => {
				if (!isIntersecting) return;
				seen.disconnect();
				for (const [at, act] of beats)
					if (prefersReducedMotion.current) act();
					else timers.push(setTimeout(act, at));
			},
			{ threshold: HALF_IN_VIEW }
		);
		seen.observe(stage);
		return () => {
			seen.disconnect();
			timers.forEach(clearTimeout);
		};
	};
}

export const typing = (text: string, startsAt: number, show: (typed: string) => void): Beat[] =>
	Array.from(text, (_, k) => [startsAt + k * KEYSTROKE_MS, () => show(text.slice(0, k + 1))]);
