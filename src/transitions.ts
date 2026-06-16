/**
 * @fileoverview View Transition API helpers.
 *
 * ## The two animation techniques used in this project
 *
 * ### 1. Circle-clip expand / collapse (open & close)
 * When a thumbnail is clicked, we record its bounding box and run a JS
 * `Element.animate()` on the `::view-transition-new(root)` pseudo-element to
 * reveal the lightbox as a circle expanding FROM the thumbnail position:
 * ```
 *  circle(thumbRadius at cx cy)  →  circle(screenRadius at cx cy)
 * ```
 * Closing reverses the animation on `::view-transition-old(root)`.
 *
 * ### 2. Named-element cross-fade (effects & mosaic)
 * Elements with a unique `view-transition-name` are captured individually.
 * Only that element transitions (not the whole page).
 *
 * ### Navigation uses CSS slide animations
 * `data-transition-direction="forward|backward"` on `<html>` lets
 * `transitions.css` pick the correct slide keyframes.
 */

// ---------------------------------------------------------------------------
// Browser-support guard
// ---------------------------------------------------------------------------

/** Returns `true` when the View Transition API is available in this browser. */
export function isViewTransitionSupported(): boolean {
  return typeof document.startViewTransition === 'function';
}

// ---------------------------------------------------------------------------
// Core transition runner
// ---------------------------------------------------------------------------

/**
 * Runs a DOM update inside a View Transition, falling back to a direct call
 * when the API is unsupported (progressive enhancement).
 *
 * @param updateFn - Synchronous DOM mutation callback.
 * @returns        The `ViewTransition` object, or `null` when unsupported.
 */
export function startTransition(updateFn: () => void): ViewTransition | null {
  if (!isViewTransitionSupported()) {
    updateFn();
    return null;
  }
  return document.startViewTransition(updateFn);
}

// ---------------------------------------------------------------------------
// Clip-path helpers for the circle-expand animation
// ---------------------------------------------------------------------------

/**
 * Computes the radius of a circle centred at `(cx, cy)` that fully covers
 * the viewport — used as the end-state of the expand animation.
 */
export function fullScreenRadius(cx: number, cy: number): number {
  return Math.hypot(
    Math.max(cx, window.innerWidth  - cx),
    Math.max(cy, window.innerHeight - cy),
  );
}

/**
 * Animates `::view-transition-new(root)` as a circle expanding from
 * `(cx, cy)` with start radius `r0` to end radius `r1`.
 *
 * @param cx         - Horizontal centre of the circle (px from viewport left).
 * @param cy         - Vertical centre of the circle (px from viewport top).
 * @param r0         - Starting radius (set to thumbnail's half-diagonal for best effect).
 * @param r1         - Ending radius (use `fullScreenRadius(cx, cy)`).
 * @param durationMs - Animation duration in milliseconds.
 */
export function animateCircleExpand(
  cx: number,
  cy: number,
  r0: number,
  r1: number,
  durationMs = 620,
): void {
  document.documentElement.animate(
    {
      clipPath: [
        `circle(${r0}px at ${cx}px ${cy}px)`,
        `circle(${r1}px at ${cx}px ${cy}px)`,
      ],
    },
    {
      duration: durationMs,
      easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
      pseudoElement: '::view-transition-new(root)',
    },
  );

  // Fade out old state (the gallery) quickly so only the expansion is prominent.
  document.documentElement.animate(
    { opacity: [1, 0] },
    {
      duration: Math.round(durationMs * 0.35),
      easing: 'ease-out',
      pseudoElement: '::view-transition-old(root)',
    },
  );
}

/**
 * Animates `::view-transition-old(root)` as a circle collapsing from
 * `(cx, cy)` — the reverse of `animateCircleExpand`.
 * The new state (gallery) fades in after a short delay.
 */
export function animateCircleCollapse(
  cx: number,
  cy: number,
  r0: number,
  r1: number,
  durationMs = 540,
): void {
  document.documentElement.animate(
    {
      clipPath: [
        `circle(${r0}px at ${cx}px ${cy}px)`,
        `circle(${r1}px at ${cx}px ${cy}px)`,
      ],
    },
    {
      duration: durationMs,
      easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
      pseudoElement: '::view-transition-old(root)',
    },
  );

  // Fade in the gallery beneath.
  document.documentElement.animate(
    { opacity: [0, 1] },
    {
      duration: Math.round(durationMs * 0.5),
      delay:    Math.round(durationMs * 0.2),
      easing: 'ease-in',
      pseudoElement: '::view-transition-new(root)',
    },
  );
}

// ---------------------------------------------------------------------------
// view-transition-name management
// ---------------------------------------------------------------------------

/**
 * Assigns a `view-transition-name` to an element.
 * Uses `setProperty` for broad compatibility.
 */
export function assignTransitionName(element: HTMLElement, name: string): void {
  element.style.setProperty('view-transition-name', name);
}

/** Removes `view-transition-name` from an element. */
export function clearTransitionName(element: HTMLElement): void {
  element.style.removeProperty('view-transition-name');
}

// ---------------------------------------------------------------------------
// Direction signalling for CSS slide animations
// ---------------------------------------------------------------------------

const DIRECTION_ATTR = 'data-transition-direction';

/** Sets `data-transition-direction` on `<html>` for the CSS slide rules. */
export function setTransitionDirection(direction: 'forward' | 'backward'): void {
  document.documentElement.setAttribute(DIRECTION_ATTR, direction);
}

/** Clears `data-transition-direction` after the slide animation completes. */
export function clearTransitionDirection(): void {
  document.documentElement.removeAttribute(DIRECTION_ATTR);
}
