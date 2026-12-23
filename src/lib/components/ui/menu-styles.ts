export const MENU_SURFACE =
	'z-70 rounded-xl bg-popover p-1 text-popover-foreground shadow-float outline-hidden motion-pop';

export const MENU_ITEM =
	"relative flex min-h-7.5 cursor-default items-center gap-2 rounded-lg px-2 py-1 text-ui outline-hidden select-none data-disabled:pointer-events-none data-disabled:text-muted-foreground pointer-coarse:min-h-11 pointer-coarse:text-sm [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

export const MENU_ITEM_FOCUS =
	'focus:bg-accent focus:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground';

export const MENU_ITEM_DESTRUCTIVE =
	'data-[variant=destructive]:text-destructive data-[variant=destructive]:focus:bg-destructive/10 data-[variant=destructive]:focus:text-destructive dark:data-[variant=destructive]:focus:bg-destructive/20 data-[variant=destructive]:*:[svg]:text-destructive';

export const MENU_LABEL = 'px-2 pt-1.5 pb-1 text-2xs font-medium text-muted-foreground';

export const MENU_SEPARATOR = '-mx-1 my-1 h-px bg-hairline';

export const MENU_SHORTCUT =
	'ml-auto shrink-0 pl-4 text-2xs tracking-wide whitespace-nowrap text-muted-foreground in-data-disabled:hidden';
