/**
 * @fileoverview Gallery class — grid, lightbox, and Effects Lab wiring.
 *
 * ## Transition strategy
 *
 * Open (thumbnail → lightbox)
 * ──────────────────────────
 *  1. Set `this.lightboxImg.src` to the thumbnail's current src so the lightbox
 *     `<img>` has real dimensions when the NEW snapshot is taken.
 *  2. Call `document.startViewTransition(() => dialog.showModal())`.
 *  3. After `.ready`, animate `::view-transition-new(root)` as a **circle expanding**
 *     from the clicked thumbnail's bounding box to full-screen.
 *  4. After `.finished`, swap in the full-resolution Cloudinary image.
 *
 * Close (lightbox → gallery)
 * ──────────────────────────
 *  Reverse: circle collapses from screen back into the thumbnail's bounding box.
 *
 * Navigate (← →)
 * ───────────────
 *  Directional CSS slide via `data-transition-direction` on `<html>`.
 *
 * Effects Lab
 * ───────────
 *  Only the lightbox `<img>` transitions (`view-transition-name: effect-image`).
 *  The gallery, dialog chrome, and everything else are static.
 */

import type { GalleryImage, CloudinaryConfig, GalleryCallbacks } from './types';
import { buildThumbnailSrcset, buildFullsizeSrcset } from './cloudinary';
import {
  startTransition,
  setTransitionDirection,
  clearTransitionDirection,
  fullScreenRadius,
  animateCircleExpand,
  animateCircleCollapse,
} from './transitions';
import { EffectsLab } from './effects';

export class Gallery {
  // ---------------------------------------------------------------------------
  // DOM references
  // ---------------------------------------------------------------------------

  private readonly container:       HTMLElement;
  private readonly dialog:          HTMLDialogElement;
  private readonly lightboxImg:     HTMLImageElement;
  private readonly lightboxCaption: HTMLElement;
  private readonly prevBtn:         HTMLButtonElement;
  private readonly nextBtn:         HTMLButtonElement;
  private readonly effectsToggle:   HTMLButtonElement;

  // ---------------------------------------------------------------------------
  // Data
  // ---------------------------------------------------------------------------

  private readonly images:    GalleryImage[];
  private readonly config:    CloudinaryConfig;
  private readonly callbacks: GalleryCallbacks;
  private readonly lab:       EffectsLab;

  private currentIndex = -1;
  private thumbnailCards: HTMLElement[]   = [];
  private thumbnailImgs:  HTMLImageElement[] = [];

  /**
   * Bounding box of the last-opened thumbnail.
   * Stored so `closePhoto()` can collapse back to the same position.
   */
  private lastThumbRect: DOMRect | null = null;

  // ---------------------------------------------------------------------------
  // Constructor
  // ---------------------------------------------------------------------------

  constructor(
    containerSelector: string,
    dialogSelector: string,
    images: GalleryImage[],
    config: CloudinaryConfig,
    callbacks: GalleryCallbacks = {},
  ) {
    const container = document.querySelector<HTMLElement>(containerSelector);
    const dialog    = document.querySelector<HTMLDialogElement>(dialogSelector);
    if (!container) throw new Error(`Gallery: no element matches "${containerSelector}"`);
    if (!dialog)    throw new Error(`Gallery: no element matches "${dialogSelector}"`);

    this.container       = container;
    this.dialog          = dialog;
    this.lightboxImg     = this.requireChild(dialog, '.lightbox__img');
    this.lightboxCaption = this.requireChild(dialog, '.lightbox__caption');
    this.prevBtn         = this.requireChild(dialog, '.lightbox__prev');
    this.nextBtn         = this.requireChild(dialog, '.lightbox__next');
    this.effectsToggle   = this.requireChild(dialog, '#effects-toggle');
    this.images          = images;
    this.config          = config;
    this.callbacks       = callbacks;

    this.lab = new EffectsLab(
      '#effects-panel',
      '#effects-strip',
      '#effects-code',
    );
    this.lab.onEffectApplied((id) => callbacks.onEffectApplied?.(id));

    this.render();
    this.bindEvents();
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  private render(): void {
    this.container.innerHTML = '';
    this.thumbnailCards = [];
    this.thumbnailImgs  = [];

    this.images.forEach((image, index) => {
      const figure = this.buildCard(image, index);
      this.container.appendChild(figure);
      this.thumbnailCards.push(figure);
      const img = figure.querySelector<HTMLImageElement>('.gallery__img');
      if (img) this.thumbnailImgs.push(img);
    });
  }

  private buildCard(image: GalleryImage, index: number): HTMLElement {
    const { src, srcset, sizes } = buildThumbnailSrcset(this.config, image.publicId);

    const img = document.createElement('img');
    img.className = 'gallery__img';
    img.src       = src;
    img.srcset    = srcset;
    img.sizes     = sizes;
    img.alt       = image.alt;
    img.loading   = 'lazy';
    img.decoding  = 'async';

    const caption = document.createElement('figcaption');
    caption.className   = 'gallery__caption';
    caption.textContent = image.alt;

    const badge = document.createElement('span');
    badge.className = 'gallery__collected-badge';
    badge.setAttribute('aria-hidden', 'true');
    badge.textContent = '★';

    const figure = document.createElement('figure');
    figure.className = 'gallery__item';
    figure.dataset['index'] = String(index);
    figure.setAttribute('role', 'button');
    figure.setAttribute('tabindex', '0');
    figure.setAttribute('aria-label', `Open photo: ${image.alt}`);
    figure.append(img, caption, badge);
    return figure;
  }

  // ---------------------------------------------------------------------------
  // Public
  // ---------------------------------------------------------------------------

  /** Adds `.is-collected` + shows the gold star badge on a thumbnail. */
  markCollected(index: number): void {
    this.thumbnailCards[index]?.classList.add('is-collected');
  }

  // ---------------------------------------------------------------------------
  // Events
  // ---------------------------------------------------------------------------

  private bindEvents(): void {
    // Click on thumbnail
    this.container.addEventListener('click', (e) => {
      const fig = (e.target as HTMLElement).closest<HTMLElement>('.gallery__item');
      if (fig?.dataset['index'] !== undefined) this.openPhoto(Number(fig.dataset['index']));
    });

    // Keyboard on thumbnail
    this.container.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const fig = (e.target as HTMLElement).closest<HTMLElement>('.gallery__item');
      if (fig?.dataset['index'] !== undefined) {
        e.preventDefault();
        this.openPhoto(Number(fig.dataset['index']));
      }
    });

    // Lightbox — close on backdrop click
    this.dialog.addEventListener('click', (e) => {
      if (e.target === this.dialog) this.closePhoto();
    });

    // Close button
    this.requireChild<HTMLButtonElement>(this.dialog, '.lightbox__close')
      .addEventListener('click', () => this.closePhoto());

    // Keyboard
    document.addEventListener('keydown', (e) => {
      if (!this.dialog.open) return;
      if (e.key === 'Escape')     { e.preventDefault(); this.closePhoto(); }
      if (e.key === 'ArrowRight') this.navigate(1);
      if (e.key === 'ArrowLeft')  this.navigate(-1);
    });

    this.prevBtn.addEventListener('click', () => this.navigate(-1));
    this.nextBtn.addEventListener('click', () => this.navigate(1));

    // Effects Lab toggle
    this.effectsToggle.addEventListener('click', () => this.toggleEffectsLab());
  }

  // ---------------------------------------------------------------------------
  // Photo open / close
  // ---------------------------------------------------------------------------

  /**
   * Opens the lightbox with a circle-expand View Transition.
   *
   * The animation expands from the thumbnail's bounding box.
   * We pre-set the lightbox `src` to the thumbnail image so the
   * NEW snapshot has real dimensions, then upgrade to full-res after `.finished`.
   */
  async openPhoto(index: number): Promise<void> {
    const image     = this.images[index];
    const thumbnail = this.thumbnailImgs[index];
    if (!image || !thumbnail) return;

    // Capture position before any DOM changes.
    const thumbRect = thumbnail.getBoundingClientRect();
    this.lastThumbRect = thumbRect;

    const cx = thumbRect.left + thumbRect.width  / 2;
    const cy = thumbRect.top  + thumbRect.height / 2;
    const r0 = Math.hypot(thumbRect.width, thumbRect.height) / 2;
    const r1 = fullScreenRadius(cx, cy);

    // Pre-populate lightbox with thumbnail src so it has dimensions.
    this.lightboxImg.src   = thumbnail.currentSrc || thumbnail.src;
    this.lightboxImg.srcset = '';
    this.lightboxImg.alt   = image.alt;

    const transition = startTransition(() => {
      this.currentIndex = index;
      this.dialog.showModal();
    });

    if (transition) {
      await transition.ready;
      animateCircleExpand(cx, cy, r0, r1);
    }

    // After animation: swap in the full-resolution Cloudinary image.
    transition?.finished.then(() => {
      const { src, srcset, sizes } = buildFullsizeSrcset(this.config, image.publicId);
      this.lightboxImg.src   = src;
      this.lightboxImg.srcset = srcset;
      this.lightboxImg.sizes = sizes;
      this.updateCaption(image);
    });

    this.lab.close();
    this.updateNavButtons();
    this.callbacks.onPhotoOpened?.(index, thumbRect);
  }

  /**
   * Closes the lightbox with a circle-collapse transition back to the thumbnail.
   */
  async closePhoto(): Promise<void> {
    if (this.currentIndex < 0) return;

    const closedIndex = this.currentIndex;
    const thumbRect   = this.lastThumbRect;
    this.lab.close();

    const cx = thumbRect ? thumbRect.left + thumbRect.width  / 2 : window.innerWidth  / 2;
    const cy = thumbRect ? thumbRect.top  + thumbRect.height / 2 : window.innerHeight / 2;
    const r0 = fullScreenRadius(cx, cy);
    const r1 = thumbRect ? Math.hypot(thumbRect.width, thumbRect.height) / 2 : 0;

    const transition = startTransition(() => {
      this.dialog.close();
      this.currentIndex = -1;
    });

    if (transition) {
      await transition.ready;
      animateCircleCollapse(cx, cy, r0, r1);
    }

    this.callbacks.onClosed?.(closedIndex);
  }

  // ---------------------------------------------------------------------------
  // Navigation
  // ---------------------------------------------------------------------------

  async navigate(direction: 1 | -1): Promise<void> {
    if (this.currentIndex < 0) return;
    const from      = this.currentIndex;
    const nextIndex = (from + direction + this.images.length) % this.images.length;
    const nextImage = this.images[nextIndex];
    if (!nextImage) return;

    this.lab.close();
    setTransitionDirection(direction > 0 ? 'forward' : 'backward');

    const { src, srcset, sizes } = buildFullsizeSrcset(this.config, nextImage.publicId);

    const t = startTransition(() => {
      this.lightboxImg.src   = src;
      this.lightboxImg.srcset = srcset;
      this.lightboxImg.sizes = sizes;
      this.lightboxImg.alt   = nextImage.alt;
      this.updateCaption(nextImage);
      this.currentIndex = nextIndex;
    });

    await t?.finished;
    clearTransitionDirection();
    this.updateNavButtons();
    this.callbacks.onNavigated?.(from, nextIndex);
  }

  // ---------------------------------------------------------------------------
  // Effects Lab
  // ---------------------------------------------------------------------------

  private toggleEffectsLab(): void {
    const panel = document.querySelector('#effects-panel');
    if (!panel) return;

    if (panel.classList.contains('is-open')) {
      this.lab.close();
      this.effectsToggle.classList.remove('is-active');
    } else {
      const image = this.images[this.currentIndex];
      if (!image) return;
      this.lab.open(this.config, image.publicId, this.lightboxImg);
      this.effectsToggle.classList.add('is-active');
    }
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  private updateCaption(image: GalleryImage): void {
    this.lightboxCaption.innerHTML = image.photographer
      ? `${image.alt}<span class="lightbox__credit">© ${image.photographer}</span>`
      : image.alt;
  }

  private updateNavButtons(): void {
    this.prevBtn.disabled = false;
    this.nextBtn.disabled = false;
  }

  private requireChild<T extends HTMLElement>(parent: Element, selector: string): T {
    const el = parent.querySelector<T>(selector);
    if (!el) throw new Error(`Gallery: element "${selector}" not found`);
    return el;
  }
}
