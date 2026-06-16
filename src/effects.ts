/**
 * @fileoverview Effects Lab — Cloudinary image transformations applied live.
 *
 * ## What this module does
 * Renders a horizontal strip of effect buttons inside the lightbox.
 * Clicking a button rewrites the Cloudinary delivery URL and cross-fades
 * the lightbox image using `view-transition-name: effect-image` — so only
 * the image transitions, not the whole page.
 *
 * ## Cloudinary effects showcased
 * Each `Effect.transform` is a valid Cloudinary transformation chain component.
 * The full delivery URL is built by `cloudinary.ts → buildEffectUrl()`.
 */

import type { CloudinaryConfig, Effect } from './types';
import { buildEffectUrl, buildEffectPreviewUrl } from './cloudinary';
import { startTransition, assignTransitionName, clearTransitionName } from './transitions';

// ---------------------------------------------------------------------------
// Effect catalogue
// ---------------------------------------------------------------------------

/**
 * All available Cloudinary effects, in display order.
 * `transform` maps directly to a Cloudinary transformation string component.
 */
export const EFFECTS: Effect[] = [
  { id: 'original',   label: 'Original',  emoji: '🖼️',  transform: '' },
  { id: 'vivid',      label: 'Vivid',     emoji: '🌈',  transform: 'e_auto_contrast/e_saturation:50' },
  { id: 'bw',         label: 'B & W',     emoji: '🎞️',  transform: 'e_grayscale' },
  { id: 'sepia',      label: 'Sepia',     emoji: '📸',  transform: 'e_sepia' },
  { id: 'cartoonify', label: 'Cartoon',   emoji: '🎨',  transform: 'e_cartoonify' },
  { id: 'oil_paint',  label: 'Oil Paint', emoji: '🖌️',  transform: 'e_oil_paint:40' },
  { id: 'art_frost',  label: 'Frost',     emoji: '❄️',  transform: 'e_art:frost' },
  { id: 'art_quartz', label: 'Quartz',    emoji: '💎',  transform: 'e_art:quartz' },
  { id: 'vignette',   label: 'Vignette',  emoji: '🔭',  transform: 'e_vignette:60' },
  { id: 'sharpen',    label: 'Sharp',     emoji: '✨',  transform: 'e_sharpen:400' },
  { id: 'blur',       label: 'Dreamy',    emoji: '🌫️',  transform: 'e_blur:300' },
  { id: 'pixelate',   label: 'Pixel Art', emoji: '👾',  transform: 'e_pixelate:8' },
];

// ---------------------------------------------------------------------------
// EffectsLab class
// ---------------------------------------------------------------------------

/**
 * Manages the Effects Lab panel, effect selection, and image cross-fading.
 */
export class EffectsLab {
  private readonly panel: HTMLElement;
  private readonly strip: HTMLElement;
  private readonly codeBadge: HTMLElement;

  private config!: CloudinaryConfig;
  private publicId  = '';
  private activeId  = 'original';
  private onApplied: ((effectId: string) => void) | undefined;

  /**
   * @param panelSelector    - CSS selector for the effects panel wrapper.
   * @param stripSelector    - CSS selector for the scrollable button strip.
   * @param codeBadgeSelector - CSS selector for the Cloudinary code display.
   */
  constructor(
    panelSelector: string,
    stripSelector: string,
    codeBadgeSelector: string,
  ) {
    this.panel     = this.require(panelSelector);
    this.strip     = this.require(stripSelector);
    this.codeBadge = this.require(codeBadgeSelector);
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  /**
   * Attaches an "Effect applied" callback (used by the game engine).
   */
  onEffectApplied(cb: (effectId: string) => void): void {
    this.onApplied = cb;
  }

  /**
   * Loads the effect strip for the given image and shows the panel.
   *
   * @param config   - Cloudinary config.
   * @param publicId - Public ID of the currently-open photo.
   * @param lightboxImg - The `<img>` element in the lightbox to update.
   */
  open(config: CloudinaryConfig, publicId: string, lightboxImg: HTMLImageElement): void {
    this.config    = config;
    this.publicId  = publicId;
    this.activeId  = 'original';

    this.buildStrip(lightboxImg);
    this.panel.classList.add('is-open');
    this.updateCodeBadge('');
  }

  /** Hides the effects panel and resets to original. */
  close(): void {
    this.panel.classList.remove('is-open');
    this.activeId = 'original';
  }

  // ---------------------------------------------------------------------------
  // Private — strip rendering
  // ---------------------------------------------------------------------------

  /**
   * Builds the effect button strip.
   * Each button shows a small Cloudinary preview thumbnail + label.
   */
  private buildStrip(lightboxImg: HTMLImageElement): void {
    this.strip.innerHTML = '';

    for (const effect of EFFECTS) {
      const btn = document.createElement('button');
      btn.className = 'effect-btn';
      btn.dataset['effectId'] = effect.id;
      btn.setAttribute('aria-label', `Apply ${effect.label} effect`);
      if (effect.id === this.activeId) btn.classList.add('is-active');

      // Small Cloudinary preview thumbnail
      const thumb = document.createElement('img');
      thumb.className = 'effect-btn__thumb';
      thumb.src = buildEffectPreviewUrl(this.config, this.publicId, effect.transform);
      thumb.alt = '';
      thumb.loading = 'lazy';
      thumb.decoding = 'async';

      const label = document.createElement('span');
      label.className = 'effect-btn__label';
      label.textContent = `${effect.emoji} ${effect.label}`;

      btn.appendChild(thumb);
      btn.appendChild(label);

      btn.addEventListener('click', () => this.applyEffect(effect, lightboxImg));
      this.strip.appendChild(btn);
    }
  }

  /**
   * Applies an effect to the lightbox image using a View Transition
   * cross-fade on just the image element (`view-transition-name: effect-image`).
   *
   * @param effect      - The effect to apply.
   * @param lightboxImg - The `<img>` to update.
   */
  private applyEffect(effect: Effect, lightboxImg: HTMLImageElement): void {
    if (effect.id === this.activeId) return;
    this.activeId = effect.id;

    // Highlight active button
    this.strip.querySelectorAll('.effect-btn').forEach((b) => b.classList.remove('is-active'));
    this.strip.querySelector(`[data-effect-id="${effect.id}"]`)?.classList.add('is-active');

    // Build the new Cloudinary URL
    const newSrc = buildEffectUrl(this.config, this.publicId, effect.transform, 1200);

    // Assign a named transition to just the image so only it cross-fades.
    assignTransitionName(lightboxImg, 'effect-image');

    const t = startTransition(() => {
      lightboxImg.src = newSrc;
      lightboxImg.srcset = '';
    });

    t?.finished.then(() => clearTransitionName(lightboxImg));

    this.updateCodeBadge(effect.transform);
    this.onApplied?.(effect.id);
  }

  /**
   * Updates the "code badge" that displays the raw Cloudinary transform.
   */
  private updateCodeBadge(transform: string): void {
    if (!transform) {
      this.codeBadge.textContent = '📋 No transform — original delivery';
      return;
    }
    // Replace '/' separators with ' / ' for readability
    this.codeBadge.textContent = `📋 ${transform.replace(/\//g, ' / ')}`;
  }

  // ---------------------------------------------------------------------------
  // DOM helper
  // ---------------------------------------------------------------------------

  private require<T extends HTMLElement>(selector: string): T {
    const el = document.querySelector<T>(selector);
    if (!el) throw new Error(`EffectsLab: element "${selector}" not found`);
    return el;
  }
}
