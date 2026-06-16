/**
 * @fileoverview Game Engine — scoring, combos, achievements, and HUD.
 *
 * ## Scoring
 * | Event                           | Points                           |
 * |---------------------------------|----------------------------------|
 * | Open a new photo                | +10 × combo                      |
 * | Revisit an already-seen photo   | +2                               |
 * | Navigate between photos         | +5 × combo                       |
 * | Apply an Effect Lab transform   | +15 (first time per effect)      |
 * | Complete the Mosaic Builder     | +50 flat                         |
 *
 * ## Combo
 * - Navigating within 3 s builds the multiplier (×1 → ×5 max).
 * - Hot glow + label appear at ×3.
 * - Combo resets when the lightbox closes or after 3 s idle.
 *
 * ## Toast queue
 * Multiple achievements can unlock simultaneously.
 * They are queued and shown one after another (6 s per toast).
 *
 * ## Floating score
 * A "+N ×M" label floats upward from the thumbnail when points are awarded.
 */

import { startTransition, isViewTransitionSupported } from './transitions';
import type { GalleryCallbacks } from './types';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const SCORE_NEW_PHOTO      = 10;
const SCORE_REVISIT        = 2;
const SCORE_COMBO_BONUS    = 5;
const SCORE_EFFECT         = 15;
const SCORE_MOSAIC         = 50;
const COMBO_TIMEOUT_MS     = 3000;
const COMBO_MAX            = 5;
const TOAST_DURATION_MS    = 6000;

// ---------------------------------------------------------------------------
// Achievement definitions
// ---------------------------------------------------------------------------

interface Achievement {
  id:        string;
  name:      string;
  icon:      string;
  condition: (s: GameState) => boolean;
}

const ACHIEVEMENTS: Achievement[] = [
  {
    id: 'first-look',
    name: 'First Look 👁️',
    icon: '👁️',
    condition: (s) => s.collected.size >= 1,
  },
  {
    id: 'speed-demon',
    name: 'Speed Demon ⚡',
    icon: '⚡',
    condition: (s) => s.comboCount >= 3,
  },
  {
    id: 'collector',
    name: 'Collector 🌟',
    icon: '🌟',
    condition: (s) => s.collected.size >= 6,
  },
  {
    id: 'completionist',
    name: 'Completionist 🏆',
    icon: '🏆',
    condition: (s) => s.collected.size >= s.totalPhotos,
  },
  {
    id: 'max-combo',
    name: 'Combo King 👑',
    icon: '👑',
    condition: (s) => s.comboCount >= COMBO_MAX,
  },
  {
    id: 'effect-explorer',
    name: 'Effect Explorer 🎨',
    icon: '🎨',
    condition: (s) => s.usedEffects.size >= 5,
  },
  {
    id: 'mosaic-master',
    name: 'Mosaic Master 🖼️',
    icon: '🖼️',
    condition: (s) => s.mosaicsCreated >= 1,
  },
  {
    id: 'high-scorer',
    name: 'High Scorer 💯',
    icon: '💯',
    condition: (s) => s.score >= 300,
  },
];

// ---------------------------------------------------------------------------
// Game state
// ---------------------------------------------------------------------------

interface GameState {
  score:                number;
  collected:            Set<number>;
  unlockedAchievements: Set<string>;
  comboCount:           number;
  comboTimerId:         ReturnType<typeof setTimeout> | null;
  totalPhotos:          number;
  usedEffects:          Set<string>;
  mosaicsCreated:       number;
}

// ---------------------------------------------------------------------------
// GameEngine
// ---------------------------------------------------------------------------

export class GameEngine {
  private state: GameState;

  // HUD elements
  private readonly scoreValueEl:       HTMLElement;
  private readonly collectedCountEl:   HTMLElement;
  private readonly comboHudEl:         HTMLElement;
  private readonly comboMultiplierEl:  HTMLElement;
  private readonly comboLabelEl:       HTMLElement;
  private readonly progressBarEl:      HTMLElement;
  private readonly progressTrackEl:    HTMLElement;
  private readonly toastEl:            HTMLElement;
  private readonly toastIconEl:        HTMLElement;
  private readonly toastNameEl:        HTMLElement;
  private readonly toastProgressEl:    HTMLElement;

  private readonly markCollectedCb: (index: number) => void;

  // Toast queue
  private toastQueue:   Achievement[] = [];
  private toastTimerId: ReturnType<typeof setTimeout> | null = null;
  private isToastVisible = false;

  // ---------------------------------------------------------------------------
  // Constructor
  // ---------------------------------------------------------------------------

  constructor(totalPhotos: number, markCollected: (index: number) => void) {
    this.markCollectedCb = markCollected;

    this.state = {
      score:                0,
      collected:            new Set(),
      unlockedAchievements: new Set(),
      comboCount:           1,
      comboTimerId:         null,
      totalPhotos,
      usedEffects:          new Set(),
      mosaicsCreated:       0,
    };

    this.scoreValueEl      = this.require('#score-value');
    this.collectedCountEl  = this.require('#collected-count');
    this.comboHudEl        = this.require('#combo-hud');
    this.comboMultiplierEl = this.require('#combo-multiplier');
    this.comboLabelEl      = this.require('.hud__combo-label');
    this.progressBarEl     = this.require('#progress-bar');
    this.progressTrackEl   = this.require('#progress-bar-track');
    this.toastEl           = this.require('#achievement-toast');
    this.toastIconEl       = this.require('#achievement-icon');
    this.toastNameEl       = this.require('#achievement-name');
    this.toastProgressEl   = this.require('#toast-progress');

    // Click toast to dismiss early
    this.toastEl.addEventListener('click', () => this.showNextToast());
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  /** Returns the GalleryCallbacks object to pass into the Gallery constructor. */
  callbacks(): GalleryCallbacks {
    return {
      onPhotoOpened: (index, thumbRect) => this.handlePhotoOpened(index, thumbRect),
      onNavigated:   ()                 => this.handleNavigated(),
      onClosed:      ()                 => this.resetCombo(),
      onEffectApplied: (id)             => this.handleEffectApplied(id),
      onMosaicCreated: ()               => this.handleMosaicCreated(),
    };
  }

  // ---------------------------------------------------------------------------
  // Event handlers
  // ---------------------------------------------------------------------------

  private handlePhotoOpened(index: number, thumbRect?: DOMRect): void {
    const isNew = !this.state.collected.has(index);

    if (isNew) {
      this.state.collected.add(index);
      this.markCollectedCb(index);
      const points = SCORE_NEW_PHOTO * this.state.comboCount;
      this.addScore(points);
      this.showFloatingScore(points, this.state.comboCount, thumbRect);
      this.renderCollectedCount();
      this.renderProgressBar();
    } else {
      this.addScore(SCORE_REVISIT);
      this.showFloatingScore(SCORE_REVISIT, 1, thumbRect);
    }

    this.checkAchievements();
  }

  private handleNavigated(): void {
    if (this.state.comboTimerId !== null) clearTimeout(this.state.comboTimerId);

    this.state.comboCount = Math.min(this.state.comboCount + 1, COMBO_MAX);
    const points = SCORE_COMBO_BONUS * this.state.comboCount;
    this.addScore(points);

    this.renderCombo();
    this.checkAchievements();
    this.state.comboTimerId = setTimeout(() => this.resetCombo(), COMBO_TIMEOUT_MS);
  }

  private handleEffectApplied(effectId: string): void {
    if (this.state.usedEffects.has(effectId)) return; // already tried
    this.state.usedEffects.add(effectId);
    this.addScore(SCORE_EFFECT);
    this.showFloatingScore(SCORE_EFFECT, 1, undefined, true);
    this.checkAchievements();
  }

  private handleMosaicCreated(): void {
    this.state.mosaicsCreated++;
    this.addScore(SCORE_MOSAIC);
    this.showFloatingScore(SCORE_MOSAIC, 1, undefined, true);
    this.checkAchievements();
  }

  private resetCombo(): void {
    this.state.comboCount = 1;
    if (this.state.comboTimerId !== null) {
      clearTimeout(this.state.comboTimerId);
      this.state.comboTimerId = null;
    }
    this.comboHudEl.classList.remove('is-active');
    this.comboMultiplierEl.removeAttribute('data-hot');
  }

  // ---------------------------------------------------------------------------
  // Scoring
  // ---------------------------------------------------------------------------

  private addScore(points: number): void {
    this.state.score += points;
    this.renderScore();
  }

  // ---------------------------------------------------------------------------
  // Achievements
  // ---------------------------------------------------------------------------

  private checkAchievements(): void {
    for (const a of ACHIEVEMENTS) {
      if (this.state.unlockedAchievements.has(a.id)) continue;
      if (!a.condition(this.state)) continue;
      this.state.unlockedAchievements.add(a.id);
      this.enqueueToast(a);
    }
  }

  /** Adds an achievement to the toast queue and starts showing if idle. */
  private enqueueToast(achievement: Achievement): void {
    this.toastQueue.push(achievement);
    if (!this.isToastVisible) this.showNextToast();
  }

  /** Shows the next toast in the queue, or hides the toast if the queue is empty. */
  private showNextToast(): void {
    if (this.toastTimerId !== null) {
      clearTimeout(this.toastTimerId);
      this.toastTimerId = null;
    }

    const next = this.toastQueue.shift();

    if (!next) {
      this.hideToast();
      return;
    }

    this.isToastVisible = true;
    this.toastIconEl.textContent = next.icon;
    this.toastNameEl.textContent = next.name;

    // Show the toast via View Transition
    const show = () => {
      this.toastEl.hidden = false;
      this.toastEl.style.setProperty('view-transition-name', 'achievement-toast');
    };

    if (isViewTransitionSupported()) {
      startTransition(show);
    } else {
      show();
    }

    // Start the progress bar drain animation
    this.toastProgressEl.style.transition = 'none';
    this.toastProgressEl.style.width      = '100%';
    requestAnimationFrame(() => {
      this.toastProgressEl.style.transition = `width ${TOAST_DURATION_MS}ms linear`;
      this.toastProgressEl.style.width      = '0%';
    });

    // Auto-advance to next toast (or hide) after the duration
    this.toastTimerId = setTimeout(() => this.showNextToast(), TOAST_DURATION_MS);
  }

  private hideToast(): void {
    this.isToastVisible = false;

    const hide = () => {
      this.toastEl.hidden = true;
      this.toastEl.style.removeProperty('view-transition-name');
    };

    if (isViewTransitionSupported()) {
      startTransition(hide);
    } else {
      hide();
    }
  }

  // ---------------------------------------------------------------------------
  // HUD rendering
  // ---------------------------------------------------------------------------

  private renderScore(): void {
    const update = () => {
      this.scoreValueEl.textContent = this.state.score.toLocaleString();
    };

    if (isViewTransitionSupported()) {
      this.scoreValueEl.style.setProperty('view-transition-name', 'score-value');
      startTransition(update)?.finished.then(() =>
        this.scoreValueEl.style.removeProperty('view-transition-name'),
      );
    } else {
      update();
    }
  }

  private renderCollectedCount(): void {
    this.collectedCountEl.textContent = String(this.state.collected.size);
  }

  private renderProgressBar(): void {
    const pct = (this.state.collected.size / this.state.totalPhotos) * 100;
    this.progressBarEl.style.width = `${pct}%`;
    this.progressTrackEl.setAttribute('aria-valuenow', String(this.state.collected.size));
  }

  private renderCombo(): void {
    this.comboHudEl.classList.add('is-active');

    const isHot = this.state.comboCount >= 3;
    if (isHot) {
      this.comboMultiplierEl.setAttribute('data-hot', 'true');
      this.comboLabelEl.textContent = 'KEEP GOING';
    } else {
      this.comboMultiplierEl.removeAttribute('data-hot');
      this.comboLabelEl.textContent = 'Combo';
    }

    if (isViewTransitionSupported()) {
      this.comboMultiplierEl.style.setProperty('view-transition-name', 'combo-multiplier');
      startTransition(() => {
        this.comboMultiplierEl.textContent = `×${this.state.comboCount}`;
      })?.finished.then(() =>
        this.comboMultiplierEl.style.removeProperty('view-transition-name'),
      );
    } else {
      this.comboMultiplierEl.textContent = `×${this.state.comboCount}`;
    }
  }

  // ---------------------------------------------------------------------------
  // Floating score popup
  // ---------------------------------------------------------------------------

  /**
   * Creates a "+N ×M" label that floats upward from the thumbnail position
   * and fades out. Uses Web Animations API (no View Transition needed).
   *
   * @param points   - Points awarded.
   * @param combo    - Current combo multiplier (shown when > 1).
   * @param rect     - Bounding rect of the thumbnail to float from.
   * @param centered - If true, floats from screen centre (used for effects/mosaic).
   */
  private showFloatingScore(
    points: number,
    combo: number,
    rect?: DOMRect,
    centered = false,
  ): void {
    const el = document.createElement('div');
    el.className = 'floating-score';
    el.setAttribute('aria-hidden', 'true');
    el.textContent = combo > 1 ? `+${points} ×${combo}` : `+${points}`;

    let x: number;
    let y: number;

    if (centered || !rect) {
      x = window.innerWidth  / 2;
      y = window.innerHeight / 2;
    } else {
      x = rect.left + rect.width  / 2;
      y = rect.top  + rect.height / 3;
    }

    el.style.left = `${x}px`;
    el.style.top  = `${y}px`;

    document.body.appendChild(el);

    el.animate(
      [
        { opacity: 1, transform: 'translate(-50%, 0) scale(1)' },
        { opacity: 0, transform: 'translate(-50%, -72px) scale(1.2)' },
      ],
      { duration: 1100, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
    ).finished.then(() => el.remove());
  }

  // ---------------------------------------------------------------------------
  // DOM helper
  // ---------------------------------------------------------------------------

  private require<T extends HTMLElement>(selector: string): T {
    const el = document.querySelector<T>(selector);
    if (!el) throw new Error(`GameEngine: element "${selector}" not found`);
    return el;
  }
}
