const CONTROL_SELECTOR = 'a[href], button, [role="button"]';

let lastClickedControl: HTMLElement | null = null;

export const isFocusable = (element: HTMLElement) =>
	element.isConnected &&
	!element.closest('[inert], [aria-hidden="true"], .fr-hidden') &&
	element.getClientRects().length > 0;

const onClick = ({ target }: MouseEvent) => {
	if (!(target instanceof Element)) return;
	const control = target.closest<HTMLElement>(CONTROL_SELECTOR);
	if (control && isFocusable(control)) lastClickedControl = control;
};

export const trackClickedControl = () => {
	document.addEventListener('click', onClick, true);
	return () => {
		document.removeEventListener('click', onClick, true);
		lastClickedControl = null;
	};
};

export const getActivatedControl = () => {
	const active = document.activeElement;
	return lastClickedControl && active?.contains(lastClickedControl)
		? lastClickedControl
		: active;
};
