const PILL =
	'touch-target pressable relative flex h-6 min-w-0 items-center gap-1.5 rounded-full border px-2 text-xs whitespace-nowrap outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 data-[state=open]:bg-muted';

export const FIELD_BADGE = `${PILL} border-hairline text-foreground`;

export const EMPTY_FIELD_BADGE = `${PILL} shrink-0 border-dashed text-muted-foreground hover:text-foreground data-[state=open]:text-foreground`;
