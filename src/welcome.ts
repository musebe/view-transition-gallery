/**
 * @fileoverview Welcome / How-to-Play overlay.
 *
 * Shows a modal dialog on first visit that explains the gallery controls,
 * scoring rules, and achievement targets.  A `localStorage` flag prevents
 * it from appearing on every page reload once the user has dismissed it.
 *
 * The dismiss animation uses `document.startViewTransition` so the dialog
 * fades out with the same spring feel as the rest of the UI.
 */

import { startTransition } from './transitions';

const STORAGE_KEY = 'vtg-welcome-seen';

/**
 * Initialises and (conditionally) opens the welcome dialog.
 *
 * Call this before constructing the Gallery so the overlay is visible
 * immediately when the page loads.
 *
 * @param force - Pass `true` to show the dialog even if it was previously dismissed.
 */
export function initWelcome(force = false): void {
  const dialog = document.querySelector<HTMLDialogElement>('#welcome-dialog');
  if (!dialog) return;

  const alreadySeen = localStorage.getItem(STORAGE_KEY) === 'true';
  if (alreadySeen && !force) return;

  dialog.showModal();
  // Trigger the CSS pop-in on the next frame so @starting-style fires.
  requestAnimationFrame(() => dialog.classList.add('is-visible'));

  // "Let's Play!" button
  dialog.querySelector<HTMLButtonElement>('#welcome-start')?.addEventListener(
    'click',
    () => dismissWelcome(dialog),
    { once: true },
  );

  // Close on backdrop click
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dismissWelcome(dialog);
  });
}

/**
 * Closes the welcome dialog with a View Transition fade-out.
 * Sets the `localStorage` flag so the dialog is not shown again.
 *
 * @param dialog - The `<dialog>` element to close.
 */
function dismissWelcome(dialog: HTMLDialogElement): void {
  localStorage.setItem(STORAGE_KEY, 'true');

  startTransition(() => {
    dialog.close();
  });
}
