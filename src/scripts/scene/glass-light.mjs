import { glassProfile } from './glass-profile.mjs';

// Unlit sRGB samples from the study. A transparent overlay cannot read
// backdrop-filter pixels. Preserve the actual background wherever possible.
const calibration = {
  nav: { base: [52, 66, 64], rest: .839, margin: 55 },
  panel: { base: [163, 153, 132], rest: .780, margin: 68 },
};

// Solve source-over for the study colour with the smallest extra opacity
// that keeps all three channels in gamut. No background readback.
function overlay(data, offset, rgb, base, opacity) {
  for (let c = 0; c < 3; c++) {
    const delta = rgb[c] - base[c];
    opacity = Math.max(opacity, delta / (delta > 0 ? 255 - base[c] : -base[c]));
  }
  data[offset + 3] = 255 * opacity;
  if (!data[offset + 3]) return;
  for (let c = 0; c < 3; c++) {
    data[offset + c] = base[c] + (rgb[c] - base[c]) / opacity;
  }
}

function attach(surface, id) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.className = 'glass-light';
  canvas.setAttribute('aria-hidden', 'true');
  surface.append(canvas);
  surface.dataset.profile = id;

  const { base, rest, margin } = calibration[id];
  const rgb = new Float64Array(3);
  let box, scale, rim, patch, previous, last;

  function raster(image, left, top, shade) {
    for (let j = 0; j < image.height; j++) {
      const y = (top + j + .5) / scale - margin;
      for (let i = 0; i < image.width; i++) {
        const x = (left + i + .5) / scale - margin;
        const alpha = shade(rgb, base, x, y);
        overlay(image.data, 4 * (j * image.width + i), rgb, base, alpha);
      }
    }
  }

  function update() {
    if (!box || scale !== Math.min(devicePixelRatio, 2)) return resize();
    const read = key => parseFloat(surface.style.getPropertyValue('--glint-' + key));
    const x = read('x'), y = read('y'), strength = read('strength');
    if (!Number.isFinite(x + y + strength)) return;
    if (last && last.x === x && last.y === y && last.strength === strength) return;
    last = { x, y, strength };
    // Only the moving neighbourhood changes. Restore its previous position
    // from the cached rim, including when the light crosses an entire face.
    if (previous) ctx.putImageData(rim, 0, 0, previous.left, previous.top, patch.width, patch.height);
    const left = Math.round(x * scale), top = Math.round(y * scale);
    raster(patch, left, top, glassProfile(id, box, x, y, strength / rest));
    ctx.putImageData(patch, left, top);
    previous = { left, top };
  }

  function resize() {
    const style = getComputedStyle(surface);
    const rect = surface.getBoundingClientRect();
    const w = rect.width - 2 * (parseFloat(style.borderLeftWidth) - 1);
    const h = rect.height - 2 * (parseFloat(style.borderTopWidth) - 1);
    if (w <= 1 || h <= 1) return;
    scale = Math.min(devicePixelRatio, 2);
    box = { x: .5, y: .5, w: w - 1, h: h - 1, r: parseFloat(style.borderTopLeftRadius) - .5 };
    canvas.width = Math.ceil((w + 2 * margin) * scale);
    canvas.height = Math.ceil((h + 2 * margin) * scale);
    Object.assign(canvas.style, {
      left: -margin - 1 + 'px', top: -margin - 1 + 'px',
      width: canvas.width / scale + 'px', height: canvas.height / scale + 'px',
    });
    rim = ctx.createImageData(canvas.width, canvas.height);
    raster(rim, 0, 0, glassProfile(id, box, 0, 0, 0));
    ctx.putImageData(rim, 0, 0);
    const side = Math.ceil(2 * margin * scale);
    patch = ctx.createImageData(side, side);
    previous = last = undefined;
    update();
  }

  new ResizeObserver(resize).observe(surface);
  new MutationObserver(update).observe(surface, { attributeFilter: ['style'] });
}

export function mountGlass(page) {
  attach(page.querySelector('.nav-link[aria-current]'), 'nav');
  attach(page.querySelector('.panel'), 'panel');
}
