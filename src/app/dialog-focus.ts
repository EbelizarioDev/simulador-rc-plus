/** Cycle through available buttons even while one of the steps is locked. */
export function cycleDialogFocus(root: HTMLElement, event: KeyboardEvent): void {
  const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button'))
    .filter(button => !button.disabled && !button.closest('[hidden]'));
  const first = buttons[0], last = buttons.at(-1);
  if (!first || !last) return;
  const active = document.activeElement;
  if (event.shiftKey ? active === first : active === last) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
}
