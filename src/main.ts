/**
 * @fileoverview Application entry point.
 *
 * Bootstraps in four steps:
 *  1. Show the welcome / How-to-Play overlay.
 *  2. Create the `GameEngine` — wires HUD + achievements.
 *  3. Create the `Gallery` — wires photo open/close/navigate events.
 *  4. Create the `MosaicBuilder` — wires mosaic HUD button + callbacks.
 *
 * ## Using your own Cloudinary account
 * Upload images, note the public IDs, replace entries in `IMAGES`, and set
 * `CLOUDINARY_CONFIG.cloudName` to your cloud name.  The demo uses Cloudinary's
 * public "demo" cloud so no account is needed to run this project.
 */

import { Gallery }       from './gallery';
import { GameEngine }    from './game';
import { MosaicBuilder } from './mosaic';
import { initWelcome }   from './welcome';
import type { CloudinaryConfig, GalleryImage } from './types';

// ---------------------------------------------------------------------------
// Cloudinary configuration
// ---------------------------------------------------------------------------

const CLOUDINARY_CONFIG: CloudinaryConfig = {
  cloudName: 'demo',
  baseUrl: 'https://res.cloudinary.com/demo',
};

// ---------------------------------------------------------------------------
// Image data
// ---------------------------------------------------------------------------

const IMAGES: GalleryImage[] = [
  {
    publicId: 'samples/landscapes/beach-boat',
    alt: 'Wooden boat on a calm tropical beach',
    photographer: 'Cloudinary Samples',
  },
  {
    publicId: 'samples/landscapes/architecture-signs',
    alt: 'Urban architecture with directional signs',
    photographer: 'Cloudinary Samples',
  },
  {
    publicId: 'samples/landscapes/girl-urban-view',
    alt: 'Girl overlooking a vibrant city skyline',
    photographer: 'Cloudinary Samples',
  },
  {
    publicId: 'samples/landscapes/nature-mountains',
    alt: 'Misty mountain peaks at sunrise',
    photographer: 'Cloudinary Samples',
  },
  {
    publicId: 'samples/animals/cat',
    alt: 'Close-up portrait of a tabby cat',
    photographer: 'Cloudinary Samples',
  },
  {
    // 'samples/animals/dog' does not exist in the demo cloud.
    publicId: 'samples/animals/reindeer',
    alt: 'Reindeer in a snowy winter landscape',
    photographer: 'Cloudinary Samples',
  },
  {
    publicId: 'samples/food/fish-vegetables',
    alt: 'Fresh fish with colourful vegetables',
    photographer: 'Cloudinary Samples',
  },
  {
    publicId: 'samples/food/spices',
    alt: 'Vibrant array of ground spices',
    photographer: 'Cloudinary Samples',
  },
  {
    publicId: 'samples/people/boy-snow-hoodie',
    alt: 'Boy in a hoodie standing in the snow',
    photographer: 'Cloudinary Samples',
  },
  {
    publicId: 'samples/people/kitchen-bar',
    alt: 'Chef working at a kitchen bar',
    photographer: 'Cloudinary Samples',
  },
  {
    publicId: 'samples/ecommerce/shoes',
    alt: 'Classic sneakers on a clean background',
    photographer: 'Cloudinary Samples',
  },
  {
    publicId: 'sample',
    alt: 'Woman in a flower field',
    photographer: 'Cloudinary Samples',
  },
];

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------

document.addEventListener('DOMContentLoaded', () => {
  // Sync total-count display with actual image count.
  const totalCountEl  = document.querySelector('#total-count');
  const progressTrack = document.querySelector('#progress-bar-track');
  if (totalCountEl)  totalCountEl.textContent = `/${IMAGES.length}`;
  if (progressTrack) progressTrack.setAttribute('aria-valuemax', String(IMAGES.length));

  // 1. Show the welcome overlay on first visit.
  initWelcome();

  // 2. Track which indices have been collected (shared between Game + Mosaic).
  const collectedSet = new Set<number>();

  // 3. Initialise the game engine.
  let gallery: Gallery;
  const game = new GameEngine(IMAGES.length, (index) => {
    collectedSet.add(index);
    gallery.markCollected(index);
  });

  // 4. Capture the single callbacks object so both Gallery and MosaicBuilder
  //    reference the same bound functions.
  const gameCbs = game.callbacks();

  // 5. Initialise the gallery, forwarding game callbacks.
  gallery = new Gallery('#gallery', '#lightbox', IMAGES, CLOUDINARY_CONFIG, gameCbs);

  // 6. Initialise the Mosaic Builder.
  const mosaic = new MosaicBuilder('#mosaic-builder', '#mosaic-result');
  mosaic.onMosaicCreated(() => gameCbs.onMosaicCreated?.());

  // Wire the HUD mosaic button — circle-expand transition from the button.
  const mosaicBtn = document.querySelector<HTMLButtonElement>('#mosaic-btn');
  mosaicBtn?.addEventListener('click', () => {
    const rect = mosaicBtn.getBoundingClientRect();
    mosaic.open(CLOUDINARY_CONFIG, IMAGES, collectedSet, rect);
  });

  // Wire the mosaic builder close button.
  document.querySelector('#mosaic-close')?.addEventListener('click', () => {
    const rect = mosaicBtn?.getBoundingClientRect();
    mosaic.close(rect);
  });
});
