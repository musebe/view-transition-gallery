# Buttery-Smooth Image Gallery Transitions
### View Transition API · Cloudinary Responsive Images · Vanilla TypeScript

A fully interactive photography gallery that demonstrates how the **View Transition API** and **Cloudinary** work together to create cinematic, buttery-smooth UI transitions — with zero JavaScript animation libraries.

Built as a companion project for the Cloudinary developer tutorial series.

---

## What this project demonstrates

| Feature | API / technique |
|---|---|
| Circle-expand open / collapse-close | `document.startViewTransition()` + JS `clip-path` on `::view-transition-new(root)` |
| Slide navigation (← →) | `data-transition-direction` attribute + CSS `@keyframes` on named pseudo-elements |
| Live effects cross-fade | `view-transition-name: effect-image` scoped to just the `<img>` element |
| Mosaic result scale reveal | `view-transition-name: mosaic-result` with spring `cubic-bezier` |
| Achievement toast queue | `view-transition-name: achievement-toast` + queued JS state machine |
| Score counter pop | `view-transition-name: score-value` with spring easing |
| Responsive Cloudinary images | `srcset` + `sizes` via `c_fill,g_auto` and `c_limit` transformations |
| Cloudinary effects (12) | `e_sepia`, `e_cartoonify`, `e_oil_paint`, `e_art:frost`, `e_pixelate`, and more |
| Cloudinary mosaic in one URL | `l_` overlay API compositing four images into a single delivery URL |
| Native modal lightbox | `<dialog>` element with `showModal()`, `::backdrop`, `@starting-style` |
| Progressive enhancement | `isViewTransitionSupported()` guard — falls back to instant DOM updates |

---

## Live demo

```
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). No Cloudinary account needed — all images are served from the public `demo` cloud.

---

## Project structure

```
view-transition-gallery/
├── index.html              # Full page markup — dialogs, HUD, gallery, lightbox
├── src/
│   ├── main.ts             # Bootstrap — wires Gallery, GameEngine, MosaicBuilder
│   ├── types.ts            # Shared TypeScript interfaces
│   ├── cloudinary.ts       # URL builders — thumbnails, srcsets, effects, mosaics
│   ├── transitions.ts      # View Transition helpers — circle expand/collapse, direction
│   ├── gallery.ts          # Gallery grid + lightbox + Effects Lab wiring
│   ├── effects.ts          # EffectsLab class — 12 Cloudinary effects with previews
│   ├── mosaic.ts           # MosaicBuilder — drag-and-drop + Cloudinary overlay URL
│   ├── game.ts             # GameEngine — scoring, combos, achievements, HUD, toasts
│   ├── welcome.ts          # Welcome / How-to-Play dialog
│   └── styles/
│       ├── gallery.css     # Grid, thumbnail cards, lightbox, effects panel
│       ├── transitions.css # All ::view-transition-* animation rules
│       └── game.css        # HUD, combo, toasts, floating scores, mosaic overlay
├── package.json
└── tsconfig.json
```

---

## Getting started

### Prerequisites

- Node.js 18+
- npm 9+

### Install and run

```bash
git clone <repo-url>
cd view-transition-gallery
npm install
npm run dev
```

### Build for production

```bash
npm run build    # tsc type-check → vite bundle
npm run preview  # preview the production build locally
```

---

## How to use your own Cloudinary images

1. [Create a free Cloudinary account](https://cloudinary.com/users/register/free).
2. Upload your images and note each **public ID**.
3. In `src/main.ts`, update two things:

```ts
// 1. Your cloud name
const CLOUDINARY_CONFIG: CloudinaryConfig = {
  cloudName: 'your-cloud-name',
  baseUrl: 'https://res.cloudinary.com/your-cloud-name',
};

// 2. Your image list
const IMAGES: GalleryImage[] = [
  { publicId: 'folder/my-photo', alt: 'A description', photographer: 'Your Name' },
  // ...
];
```

No other changes are required — all Cloudinary URLs are built dynamically by `src/cloudinary.ts`.

---

## Key concepts

### Circle-expand transition (open lightbox)

When a thumbnail is clicked, the lightbox opens as a circle that expands from the thumbnail's exact screen position to fill the viewport:

```ts
// transitions.ts
export function animateCircleExpand(cx, cy, r0, r1, durationMs = 620) {
  document.documentElement.animate(
    { clipPath: [`circle(${r0}px at ${cx}px ${cy}px)`, `circle(${r1}px at ${cx}px ${cy}px)`] },
    { duration: durationMs, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' },
  );
}
```

The old state (gallery) fades out quickly while the circle expands. Closing collapses the circle back into the thumbnail's position.

### Scoped element transitions (Effects Lab)

Only the lightbox `<img>` transitions when an effect is applied — the rest of the page is completely static. This is done by assigning a `view-transition-name` to just that element before calling `startViewTransition`:

```ts
// effects.ts — applyEffect()
assignTransitionName(lightboxImg, 'effect-image');     // scope the transition
const t = startTransition(() => { lightboxImg.src = newSrc; });
t?.finished.then(() => clearTransitionName(lightboxImg)); // clean up
```

The CSS in `transitions.css` then provides the blur/saturate animation for `effect-image`.

### Cloudinary Responsive Images

Every thumbnail uses `srcset` with 4 width variants built by `cloudinary.ts`:

```
https://res.cloudinary.com/demo/image/upload/c_fill,g_auto,w_200,ar_4:3/f_auto/q_auto/samples/landscapes/beach-boat 200w,
https://res.cloudinary.com/demo/image/upload/c_fill,g_auto,w_400,ar_4:3/f_auto/q_auto/samples/landscapes/beach-boat 400w,
...
```

`c_fill,g_auto` crops to the target ratio using AI-powered content-aware gravity. `f_auto` and `q_auto` are kept as **separate chained segments** (separated by `/`) — never comma-joined — so Cloudinary applies format negotiation after the content transformation.

### Cloudinary Mosaic (single URL)

Four images are composited into one 800×600 image using Cloudinary's overlay (`l_`) API. The public IDs use `:` instead of `/` as path separators inside overlay parameters:

```
c_fill,w_800,h_600/
l_samples:landscapes:beach-boat/c_fill,w_400,h_300/fl_layer_apply,x_-200,y_-150/
l_samples:landscapes:nature-mountains/c_fill,w_400,h_300/fl_layer_apply,x_200,y_-150/
l_samples:animals:cat/c_fill,w_400,h_300/fl_layer_apply,x_-200,y_150/
l_samples:food:spices/c_fill,w_400,h_300/fl_layer_apply,x_200,y_150/
f_auto/q_auto/sample
```

This entire composition is a **single Cloudinary delivery URL** — no server-side code, no image editing software.

### Native `<dialog>` lightbox

The lightbox is a standard HTML `<dialog>` element. No custom focus trapping, no `z-index` wars:

```html
<dialog id="lightbox" class="lightbox" aria-label="Photo lightbox" aria-modal="true">
  <!-- ... -->
</dialog>
```

```ts
dialog.showModal();  // open — traps focus, enables Escape key, shows ::backdrop
dialog.close();      // close
```

The `::backdrop` fades in via `@starting-style` — a CSS rule that defines the element's state at the moment it first becomes visible, so the browser can interpolate from it.

---

## Cloudinary transformations reference

| Effect | Transformation |
|---|---|
| Vivid | `e_auto_contrast/e_saturation:50` |
| B & W | `e_grayscale` |
| Sepia | `e_sepia` |
| Cartoon | `e_cartoonify` |
| Oil Paint | `e_oil_paint:40` |
| Frost (art) | `e_art:frost` |
| Quartz (art) | `e_art:quartz` |
| Vignette | `e_vignette:60` |
| Sharp | `e_sharpen:400` |
| Dreamy | `e_blur:300` |
| Pixel Art | `e_pixelate:8` |

---

## Game mechanics

| Event | Points |
|---|---|
| Open a new photo | +10 × combo multiplier |
| Revisit a seen photo | +2 |
| Navigate between photos quickly | +5 × combo multiplier |
| Apply an effect (first time per effect) | +15 |
| Create a mosaic | +50 |

**Combo** builds by navigating within 3 seconds (max ×5). At ×3 the multiplier glows.

### Achievements

| Achievement | Condition |
|---|---|
| 👁️ First Look | Open any photo |
| ⚡ Speed Demon | Build a ×3 combo |
| 🌟 Collector | Collect 6 photos |
| 🏆 Completionist | Collect all 12 photos |
| 👑 Combo King | Hit ×5 combo |
| 🎨 Effect Explorer | Try 5 different effects |
| 🖼️ Mosaic Master | Build your first mosaic |
| 💯 High Scorer | Reach 300 points |

---

## Browser support

The View Transition API is supported in Chrome 111+, Edge 111+, and Safari 18+. Firefox does not yet support it. The project includes a `isViewTransitionSupported()` guard in every transition call — all interactions work correctly in unsupported browsers, just without the animations.

---

## Tech stack

| Tool | Version | Role |
|---|---|---|
| Vite | 5.2 | Dev server + production bundler |
| TypeScript | 5.4 | Strict typing, TSDoc comments |
| Vanilla JS | ES2022 | No framework — Web APIs only |
| Cloudinary | Demo cloud | Image delivery + transformations |
| View Transition API | Level 1 | Page + element animations |
| Web Animations API | — | Floating score popups |
| HTML `<dialog>` | — | Native modal lightbox |

---

## License

MIT
