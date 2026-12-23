import type { Component } from 'svelte';
import AlarmClock from '@lucide/svelte/icons/alarm-clock';
import BellOff from '@lucide/svelte/icons/bell-off';
import ExternalLink from '@lucide/svelte/icons/external-link';
import FolderInput from '@lucide/svelte/icons/folder-input';
import Link from '@lucide/svelte/icons/link';
import MailOpen from '@lucide/svelte/icons/mail-open';
import Maximize2 from '@lucide/svelte/icons/maximize-2';
import PanelRightOpen from '@lucide/svelte/icons/panel-right-open';
import SquareCheck from '@lucide/svelte/icons/square-check';

export const MENU_ICONS: Record<string, Component> = {
	peek: PanelRightOpen,
	page: Maximize2,
	main: ExternalLink,
	github: ExternalLink,
	categories: FolderInput,
	snooze: AlarmClock,
	mute: BellOff,
	read: MailOpen,
	copy: Link,
	select: SquareCheck,
	selectAll: SquareCheck
};
