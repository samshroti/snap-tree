/**
 * Non-destructive Canvas rendering engine for Snap Tree.
 * Replays ordered rows from public.media_edit_steps onto an HTML5 Canvas.
 */

export const FILTER_PRESETS = {
  none: '',
  vivid: 'contrast(1.14) saturate(1.28)',
  mono: 'grayscale(1) contrast(1.15)',
  warm_film: 'sepia(0.24) saturate(1.15) brightness(1.03)',
  cool_fade: 'contrast(0.92) brightness(1.06) hue-rotate(-8deg) saturate(0.9)',
  dramatic: 'contrast(1.3) saturate(0.85) brightness(0.95)',
};

/**
 * Renders an HTMLImageElement onto a target <canvas> by replaying all active steps in order.
 */
export function renderEditPipelineToCanvas(img, canvas, steps = []) {
  if (!img || !canvas) return;

  const activeSteps = [...steps]
    .sort((a, b) => a.step_index - b.step_index)
    .filter((step) => step.params?.enabled !== false);

  // 1. Resolve geometry transforms (crop, rotate, flip)
  let crop = { x: 0, y: 0, w: 1, h: 1 }; // normalized 0..1
  let rotationDeg = 0;
  let flipH = false;
  let flipV = false;

  // 2. Resolve color/tone adjustments
  let brightness = 100; // %
  let contrast = 100;   // %
  let saturate = 100;   // %
  let sepia = 0;        // %
  let blur = 0;         // px
  let presetFilter = '';

  for (const step of activeSteps) {
    const p = step.params || {};
    switch (step.operation) {
      case 'crop':
        crop = {
          x: Math.max(0, Math.min(0.95, p.x ?? 0)),
          y: Math.max(0, Math.min(0.95, p.y ?? 0)),
          w: Math.max(0.05, Math.min(1, p.w ?? 1)),
          h: Math.max(0.05, Math.min(1, p.h ?? 1)),
        };
        break;
      case 'rotate':
        rotationDeg = (rotationDeg + (p.angle || 0)) % 360;
        break;
      case 'flip':
        if (p.axis === 'horizontal') flipH = !flipH;
        if (p.axis === 'vertical') flipV = !flipV;
        break;
      case 'adjust':
        if (p.brightness !== undefined) brightness = p.brightness;
        if (p.contrast !== undefined) contrast = p.contrast;
        if (p.saturate !== undefined) saturate = p.saturate;
        if (p.warmth !== undefined) sepia = Math.max(0, p.warmth);
        if (p.blur !== undefined) blur = Math.max(0, p.blur);
        break;
      case 'filter':
        presetFilter = FILTER_PRESETS[p.preset] || '';
        break;
      default:
        break;
    }
  }

  // Source crop rect in natural image pixels
  const sx = Math.round(img.naturalWidth * crop.x);
  const sy = Math.round(img.naturalHeight * crop.y);
  const sw = Math.max(1, Math.round(img.naturalWidth * crop.w));
  const sh = Math.max(1, Math.round(img.naturalHeight * crop.h));

  // Swap output dimensions on 90° / 270° rotation
  const normalizedRot = ((rotationDeg % 360) + 360) % 360;
  const swapAxes = normalizedRot === 90 || normalizedRot === 270;
  canvas.width = swapAxes ? sh : sw;
  canvas.height = swapAxes ? sw : sh;

  const ctx = canvas.getContext('2d');
  ctx.save();

  ctx.filter = [
    `brightness(${brightness}%)`,
    `contrast(${contrast}%)`,
    `saturate(${saturate}%)`,
    sepia > 0 ? `sepia(${sepia}%)` : '',
    blur > 0 ? `blur(${blur}px)` : '',
    presetFilter,
  ]
    .filter(Boolean)
    .join(' ');

  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((normalizedRot * Math.PI) / 180);
  ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);

  ctx.drawImage(img, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
  ctx.restore();
}

/**
 * Exports the current non-destructive edit stack as a downloadable Blob (JPEG/PNG/WebP).
 */
export async function exportEditedBlob(img, steps = [], mimeType = 'image/jpeg', quality = 0.92) {
  const offscreen = document.createElement('canvas');
  renderEditPipelineToCanvas(img, offscreen, steps);

  return new Promise((resolve) => {
    offscreen.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}