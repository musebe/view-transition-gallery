/**
 * @fileoverview Shared TypeScript interfaces for the gallery demo.
 */

/** A single image entry in the gallery. */
export interface GalleryImage {
  /** Cloudinary public ID (e.g. "samples/landscapes/beach-boat"). */
  publicId: string;
  /** Descriptive alt text shown as the caption. */
  alt: string;
  /** Optional photographer credit displayed in the lightbox. */
  photographer?: string;
}

/** Cloudinary account configuration. */
export interface CloudinaryConfig {
  /** Your Cloudinary cloud name. */
  cloudName: string;
  /** Root delivery URL: `https://res.cloudinary.com/<cloud_name>` */
  baseUrl: string;
}

/** A fully-resolved responsive image ready for an `<img>` element. */
export interface ResponsiveImage {
  src: string;
  srcset: string;
  sizes: string;
}

/**
 * A Cloudinary image effect — transformation code + display metadata.
 * Used by the Effects Lab panel inside the lightbox.
 */
export interface Effect {
  /** Unique string used to track which effect is active. */
  id: string;
  /** Human-readable label shown on the button. */
  label: string;
  /** Emoji icon shown on the button. */
  emoji: string;
  /**
   * Cloudinary transformation chain component(s) to apply.
   * Empty string means "original, no effect".
   * Multiple chained components are joined with `/` internally.
   */
  transform: string;
}

/**
 * Lifecycle callbacks the Gallery fires at key moments.
 * Pass these to the Gallery constructor to hook in external logic.
 */
export interface GalleryCallbacks {
  /** Fired after a photo is opened. `thumbRect` is the thumbnail's bounding box. */
  onPhotoOpened?: (index: number, thumbRect: DOMRect) => void;
  /** Fired after navigating to the next or previous photo. */
  onNavigated?: (fromIndex: number, toIndex: number) => void;
  /** Fired after the lightbox closes. */
  onClosed?: (index: number) => void;
  /** Fired after a Cloudinary effect is applied via the Effects Lab. */
  onEffectApplied?: (effectId: string) => void;
  /** Fired after the Mosaic Builder creates a mosaic. */
  onMosaicCreated?: () => void;
}
