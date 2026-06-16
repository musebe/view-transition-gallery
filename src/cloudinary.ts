/**
 * @fileoverview Cloudinary URL builders — thumbnails, full-size, effects, and mosaics.
 *
 * Transformation chain rules followed throughout:
 * 1. `f_auto` and `q_auto` are always **separate** chained components (separated by `/`).
 * 2. Content transforms come **before** format and quality.
 * 3. Width is always paired with an explicit crop mode.
 */

import type { CloudinaryConfig, ResponsiveImage } from './types';

// ---------------------------------------------------------------------------
// Widths
// ---------------------------------------------------------------------------

const THUMBNAIL_WIDTHS = [200, 400, 600, 800] as const;
const FULLSIZE_WIDTHS  = [800, 1200, 1600, 2000] as const;

// ---------------------------------------------------------------------------
// Core URL builder
// ---------------------------------------------------------------------------

/**
 * Builds a Cloudinary delivery URL.
 *
 * ```
 * https://res.cloudinary.com/<cloud>/image/upload/<transformation>/<publicId>
 * ```
 */
export function buildUrl(
  config: CloudinaryConfig,
  publicId: string,
  transformation: string,
): string {
  return `${config.baseUrl}/image/upload/${transformation}/${publicId}`;
}

// ---------------------------------------------------------------------------
// Thumbnails
// ---------------------------------------------------------------------------

/**
 * Single thumbnail at `width` px — smart-cropped to 4:3 with `g_auto`.
 */
export function buildThumbnailUrl(
  config: CloudinaryConfig,
  publicId: string,
  width: number,
): string {
  return buildUrl(config, publicId, `c_fill,g_auto,w_${width},ar_4:3/f_auto/q_auto`);
}

/**
 * Responsive thumbnail with a four-width `srcset` for the gallery grid.
 */
export function buildThumbnailSrcset(
  config: CloudinaryConfig,
  publicId: string,
): ResponsiveImage {
  const srcset = THUMBNAIL_WIDTHS
    .map((w) => `${buildThumbnailUrl(config, publicId, w)} ${w}w`)
    .join(', ');

  return {
    src: buildThumbnailUrl(config, publicId, 400),
    srcset,
    sizes: '(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw',
  };
}

// ---------------------------------------------------------------------------
// Full-size (lightbox)
// ---------------------------------------------------------------------------

/**
 * Full-size URL at `width` px — scale-down only (`c_limit`) to preserve ratio.
 */
export function buildFullsizeUrl(
  config: CloudinaryConfig,
  publicId: string,
  width: number,
): string {
  return buildUrl(config, publicId, `c_limit,w_${width}/f_auto/q_auto`);
}

/**
 * Responsive full-size image with srcset for the lightbox.
 */
export function buildFullsizeSrcset(
  config: CloudinaryConfig,
  publicId: string,
): ResponsiveImage {
  const srcset = FULLSIZE_WIDTHS
    .map((w) => `${buildFullsizeUrl(config, publicId, w)} ${w}w`)
    .join(', ');

  return {
    src: buildFullsizeUrl(config, publicId, 1200),
    srcset,
    sizes: '100vw',
  };
}

// ---------------------------------------------------------------------------
// Effects Lab
// ---------------------------------------------------------------------------

/**
 * Builds a URL with a Cloudinary effect applied.
 *
 * The `effectTransform` string is inserted as an additional chained component
 * between the resize and the format/quality optimisations.
 *
 * @example
 * ```ts
 * buildEffectUrl(cfg, 'samples/animals/cat', 'e_sepia', 1200);
 * // → …/c_limit,w_1200/e_sepia/f_auto/q_auto/samples/animals/cat
 * ```
 *
 * @param effectTransform - Cloudinary transform string (empty = no effect).
 * @param width           - Maximum display width in pixels.
 */
export function buildEffectUrl(
  config: CloudinaryConfig,
  publicId: string,
  effectTransform: string,
  width = 1200,
): string {
  const parts = [`c_limit,w_${width}`];
  if (effectTransform) parts.push(effectTransform);
  parts.push('f_auto', 'q_auto');
  return buildUrl(config, publicId, parts.join('/'));
}

/**
 * Small effect preview thumbnail — used in the Effects Lab button strip.
 *
 * @param effectTransform - Cloudinary transform string (empty = no effect).
 */
export function buildEffectPreviewUrl(
  config: CloudinaryConfig,
  publicId: string,
  effectTransform: string,
): string {
  const parts = ['c_fill,g_auto,w_120,h_80'];
  if (effectTransform) parts.push(effectTransform);
  parts.push('f_auto', 'q_auto');
  return buildUrl(config, publicId, parts.join('/'));
}

// ---------------------------------------------------------------------------
// Mosaic Builder
// ---------------------------------------------------------------------------

/**
 * Builds a single Cloudinary URL that composites **four images** into a
 * 2×2 mosaic using the overlay (`l_`) transformation.
 *
 * ## How it works
 * Cloudinary's overlay system lets you layer images on top of a base image
 * using URL-chained components:
 * ```
 * l_<public_id_with_colons>/<transform_on_layer>/fl_layer_apply,x_<n>,y_<n>
 * ```
 * We use an 800 × 600 base canvas (filled from the neutral "sample" asset)
 * and place four 400 × 300 tiles at each quadrant:
 *
 * ```
 * ┌──────────┬──────────┐
 * │  slot 0  │  slot 1  │  (–200, –150)  (+200, –150)
 * ├──────────┼──────────┤
 * │  slot 2  │  slot 3  │  (–200, +150)  (+200, +150)
 * └──────────┴──────────┘
 * ```
 * Coordinates are pixel offsets from the canvas centre (Cloudinary default).
 *
 * @param publicIds - Exactly four public IDs, one per slot (top-left → bottom-right).
 * @returns Full Cloudinary delivery URL.
 */
export function buildMosaicUrl(
  config: CloudinaryConfig,
  publicIds: readonly [string, string, string, string],
): string {
  // Pixel offsets from the 800×600 canvas centre for each 400×300 tile.
  const positions = [
    { x: -200, y: -150 }, // top-left
    { x:  200, y: -150 }, // top-right
    { x: -200, y:  150 }, // bottom-left
    { x:  200, y:  150 }, // bottom-right
  ] as const;

  const overlayComponents = publicIds.map((publicId, i) => {
    // Cloudinary requires colons instead of slashes in overlay public IDs.
    const layerId = publicId.replace(/\//g, ':');
    const { x, y } = positions[i]!;
    // Each overlay is three URL components:
    //   1. l_{id}           — start the overlay layer
    //   2. c_fill,w_,h_     — transform that layer
    //   3. fl_layer_apply   — commit and position the layer
    return `l_${layerId}/c_fill,w_400,h_300/fl_layer_apply,x_${x},y_${y}`;
  });

  const transformation = [
    'c_fill,w_800,h_600', // base canvas
    ...overlayComponents,  // four image tiles
    'f_auto',              // best format
    'q_auto',              // best quality
  ].join('/');

  // "sample" is a neutral Cloudinary demo asset used as the base canvas.
  // The four overlays cover it completely, so it never shows through.
  return buildUrl(config, 'sample', transformation);
}
