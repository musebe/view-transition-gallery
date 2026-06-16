/**
 * @fileoverview Mosaic Builder — drag-and-drop 2×2 photo mosaic.
 *
 * ## How it works
 * 1. The user opens the Mosaic Builder (full-screen overlay) via the HUD button.
 * 2. Collected gallery photos appear as draggable cards in a source strip.
 * 3. The user drags (or taps on mobile) photos into four drop slots.
 * 4. When all four slots are filled, "Create Mosaic!" activates.
 * 5. Clicking it calls `cloudinary.ts → buildMosaicUrl()` to generate a single
 *    Cloudinary URL that composites all four images using the overlay (`l_`) API.
 * 6. The result is shown in a `<dialog>` with a scale-reveal View Transition.
 *
 * ## Mobile support
 * On touch devices drag-and-drop is replaced with tap-to-add: tapping a photo
 * in the source strip places it in the next empty slot.
 */

import type { CloudinaryConfig, GalleryImage } from './types';
import { buildMosaicUrl, buildThumbnailUrl } from './cloudinary';
import { startTransition, assignTransitionName, clearTransitionName, animateCircleExpand, fullScreenRadius } from './transitions';

// ---------------------------------------------------------------------------
// Slot count
// ---------------------------------------------------------------------------

const SLOT_COUNT = 4;

// ---------------------------------------------------------------------------
// MosaicBuilder class
// ---------------------------------------------------------------------------

export class MosaicBuilder {
  private readonly overlay:     HTMLElement;
  private readonly slotEls:     HTMLElement[];
  private readonly sourceGrid:  HTMLElement;
  private readonly createBtn:   HTMLButtonElement;
  private readonly urlDisplay:  HTMLElement;
  private readonly resultDialog: HTMLDialogElement;
  private readonly resultImg:   HTMLImageElement;
  private readonly resultUrlEl: HTMLElement;
  private readonly closeBtn:    HTMLButtonElement;

  private slots:    (GalleryImage | null)[] = [null, null, null, null];
  private images:   GalleryImage[] = [];
  private config!:  CloudinaryConfig;
  private onCreated: (() => void) | undefined;

  /**
   * @param overlaySelector - CSS selector for the builder fullscreen panel.
   * @param resultSelector  - CSS selector for the result `<dialog>`.
   */
  constructor(overlaySelector: string, resultSelector: string) {
    this.overlay      = this.require(overlaySelector);
    this.slotEls      = Array.from(this.overlay.querySelectorAll<HTMLElement>('.mosaic-slot'));
    this.sourceGrid   = this.require('#mosaic-sources');
    this.createBtn    = this.require<HTMLButtonElement>('#mosaic-create');
    this.urlDisplay   = this.require('#mosaic-url-display');
    this.resultDialog = this.require<HTMLDialogElement>(resultSelector);
    this.resultImg    = this.require<HTMLImageElement>('#mosaic-result-img');
    this.resultUrlEl  = this.require('#mosaic-result-url');
    this.closeBtn     = this.require<HTMLButtonElement>('#mosaic-result-close');

    this.bindSlotEvents();
    this.createBtn.addEventListener('click', () => this.buildAndShow());
    this.closeBtn.addEventListener('click', () => this.resultDialog.close());
    this.resultDialog.addEventListener('click', (e) => {
      if (e.target === this.resultDialog) this.resultDialog.close();
    });
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  /** Registers a callback for when a mosaic is created (used by game engine). */
  onMosaicCreated(cb: () => void): void { this.onCreated = cb; }

  /**
   * Opens the Mosaic Builder with a circle-expand View Transition from `triggerRect`.
   *
   * @param config       - Cloudinary account configuration.
   * @param allImages    - Full gallery image list.
   * @param collectedSet - Set of collected indices to show in the source strip.
   * @param triggerRect  - Bounding rect of the button that was clicked (for the animation).
   */
  open(
    config: CloudinaryConfig,
    allImages: GalleryImage[],
    collectedSet: Set<number>,
    triggerRect: DOMRect,
  ): void {
    this.config = config;
    this.images = allImages;
    this.slots  = [null, null, null, null];

    this.renderSourceGrid(collectedSet);
    this.renderSlots();
    this.updateCreateBtn();

    const cx = triggerRect.left + triggerRect.width  / 2;
    const cy = triggerRect.top  + triggerRect.height / 2;
    const r1 = fullScreenRadius(cx, cy);

    const t = startTransition(() => {
      this.overlay.hidden = false;
    });

    if (t) {
      t.ready.then(() => {
        animateCircleExpand(cx, cy, 0, r1, 550);
      });
    }
  }

  /**
   * Closes the Mosaic Builder with a View Transition.
   */
  close(triggerRect?: DOMRect): void {
    const t = startTransition(() => {
      this.overlay.hidden = true;
    });

    if (t && triggerRect) {
      const cx = triggerRect.left + triggerRect.width  / 2;
      const cy = triggerRect.top  + triggerRect.height / 2;
      const r0 = fullScreenRadius(cx, cy);

      t.ready.then(() => {
        // Collapse into top-left corner (close button area)
        import('./transitions').then(({ animateCircleCollapse }) => {
          animateCircleCollapse(cx, cy, r0, 0, 480);
        });
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Source grid
  // ---------------------------------------------------------------------------

  /**
   * Renders the collected photos as draggable cards in the source strip.
   */
  private renderSourceGrid(collectedSet: Set<number>): void {
    this.sourceGrid.innerHTML = '';

    // Show only collected photos (with uncollected ones greyed out).
    this.images.forEach((image, index) => {
      const card = document.createElement('div');
      card.className = 'mosaic-source-card';
      card.dataset['index'] = String(index);

      const img = document.createElement('img');
      img.src = buildThumbnailUrl(this.config, image.publicId, 200);
      img.alt = image.alt;
      img.loading = 'lazy';
      img.draggable = false; // drag is on the card, not the img

      const label = document.createElement('span');
      label.className = 'mosaic-source-card__label';
      label.textContent = image.alt;

      card.appendChild(img);
      card.appendChild(label);

      if (collectedSet.has(index)) {
        card.draggable = true;
        card.classList.add('is-collected');
        this.bindCardEvents(card, image);
      } else {
        card.classList.add('is-locked');
        card.setAttribute('aria-disabled', 'true');
        card.title = 'Open this photo first to unlock it';
      }

      this.sourceGrid.appendChild(card);
    });
  }

  // ---------------------------------------------------------------------------
  // Slot rendering & events
  // ---------------------------------------------------------------------------

  /** Re-renders all four slots based on `this.slots`. */
  private renderSlots(): void {
    this.slotEls.forEach((slotEl, i) => {
      const image = this.slots[i] ?? null;
      slotEl.innerHTML = '';
      slotEl.classList.toggle('is-filled', image !== null);
      slotEl.classList.remove('is-over');

      if (image) {
        const img = document.createElement('img');
        img.src = buildThumbnailUrl(this.config, image.publicId, 400);
        img.alt = image.alt;
        img.className = 'mosaic-slot__img';

        const removeBtn = document.createElement('button');
        removeBtn.className = 'mosaic-slot__remove';
        removeBtn.setAttribute('aria-label', 'Remove photo from slot');
        removeBtn.textContent = '×';
        removeBtn.addEventListener('click', () => {
          this.slots[i] = null;
          this.renderSlots();
          this.updateCreateBtn();
        });

        slotEl.appendChild(img);
        slotEl.appendChild(removeBtn);
      } else {
        const placeholder = document.createElement('span');
        placeholder.className = 'mosaic-slot__placeholder';
        placeholder.textContent = `Drop photo ${i + 1} here`;
        slotEl.appendChild(placeholder);
      }
    });
  }

  /**
   * Wires drag-and-drop AND click-to-add onto a source card.
   */
  private bindCardEvents(card: HTMLElement, image: GalleryImage): void {
    // --- Desktop: drag and drop ---
    card.addEventListener('dragstart', (e) => {
      card.classList.add('is-dragging');
      e.dataTransfer?.setData('text/plain', image.publicId);
    });

    card.addEventListener('dragend', () => card.classList.remove('is-dragging'));

    // --- Mobile fallback: tap to add to next empty slot ---
    card.addEventListener('click', () => this.addToNextSlot(image));
  }

  /**
   * Wires dragover / drop onto each slot element.
   */
  private bindSlotEvents(): void {
    this.slotEls.forEach((slotEl, i) => {
      slotEl.addEventListener('dragover', (e) => {
        e.preventDefault();
        slotEl.classList.add('is-over');
      });

      slotEl.addEventListener('dragleave', () => slotEl.classList.remove('is-over'));

      slotEl.addEventListener('drop', (e) => {
        e.preventDefault();
        slotEl.classList.remove('is-over');

        const publicId = e.dataTransfer?.getData('text/plain');
        if (!publicId) return;

        const image = this.images.find((img) => img.publicId === publicId);
        if (!image) return;

        this.slots[i] = image;
        this.renderSlots();
        this.updateCreateBtn();
      });
    });
  }

  /**
   * Adds `image` to the next empty slot (mobile tap fallback).
   */
  private addToNextSlot(image: GalleryImage): void {
    const emptyIndex = this.slots.findIndex((s) => s === null);
    if (emptyIndex < 0) return; // all slots full
    this.slots[emptyIndex] = image;
    this.renderSlots();
    this.updateCreateBtn();
  }

  // ---------------------------------------------------------------------------
  // Mosaic creation
  // ---------------------------------------------------------------------------

  /** Enables/disables the Create Mosaic button and updates the URL preview. */
  private updateCreateBtn(): void {
    const full = this.slots.every((s) => s !== null);
    this.createBtn.disabled = !full;

    if (full) {
      const ids = this.slots.map((s) => s!.publicId) as [string, string, string, string];
      const url = buildMosaicUrl(this.config, ids);
      this.urlDisplay.textContent = `📋 ${url.replace(/^https?:\/\/[^/]+\//, '').slice(0, 80)}…`;
    } else {
      const filled = this.slots.filter(Boolean).length;
      this.urlDisplay.textContent = `Fill ${SLOT_COUNT - filled} more slot${SLOT_COUNT - filled !== 1 ? 's' : ''} to generate the mosaic URL`;
    }
  }

  /**
   * Generates the Cloudinary mosaic URL and opens the result dialog
   * with a scale-reveal View Transition.
   */
  private buildAndShow(): void {
    const ids = this.slots.map((s) => s!.publicId) as [string, string, string, string];
    const url = buildMosaicUrl(this.config, ids);

    assignTransitionName(this.resultDialog, 'mosaic-result');

    const t = startTransition(() => {
      this.resultImg.src = url;
      this.resultImg.alt = 'Your Cloudinary mosaic';
      this.resultUrlEl.textContent = url;
      this.resultDialog.showModal();
    });

    t?.finished.then(() => clearTransitionName(this.resultDialog));
    this.onCreated?.();
  }

  // ---------------------------------------------------------------------------
  // DOM helper
  // ---------------------------------------------------------------------------

  private require<T extends HTMLElement>(selector: string): T {
    const el = document.querySelector<T>(selector);
    if (!el) throw new Error(`MosaicBuilder: element "${selector}" not found`);
    return el;
  }
}
