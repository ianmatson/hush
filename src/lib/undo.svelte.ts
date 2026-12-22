import { toast, type ExternalToast } from 'svelte-sonner';
import { keysOf } from '$lib/keys.svelte';
import { touchScreen } from '$lib/viewport';

const REMEMBERED_ACTIONS = 20;

interface Step {
	toastId: string | number;
	takeBack: () => unknown;
}

let steps = $state.raw<Step[]>([]);
let toastCount = 0;

function run(step: Step) {
	if (!steps.includes(step)) return;
	steps = steps.filter((s) => s !== step);
	toast.dismiss(step.toastId);
	void step.takeBack();
}

export const undo = {
	get possible() {
		return steps.length > 0;
	},
	last(): boolean {
		const step = steps.at(-1);
		if (step) run(step);
		return !!step;
	}
};

function undoLabel(): string {
	const key = touchScreen.current ? undefined : keysOf('undo')[0];
	return key ? `Undo ${key.replaceAll(' ', '')}` : 'Undo';
}

export function undoable(
	takeBack: () => unknown,
	toastId: string | number = `undoable-${++toastCount}`
): Pick<ExternalToast, 'id' | 'action'> {
	const step = { toastId, takeBack };
	steps = [...steps, step].slice(-REMEMBERED_ACTIONS);
	return { id: toastId, action: { label: undoLabel(), onClick: () => run(step) } };
}
