// Fixed coordinates refer to the approved 1672 × 941 artwork; no geometry moves.
export const HERO_WIDTH = 1672;
export const HERO_HEIGHT = 941;

const BLUE_PERIOD = 8;
const SUN_PERIOD = 9;
const BLUE_STRENGTH = .85;
const SUN_STRENGTH = .82;

const smooth = (a, b, x) => {
  const u = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
const cycle = (t, p) => ((t / p) % 1 + 1) % 1;
export const bluePulse = t => .5 - .5 * Math.cos(Math.PI * 2 * cycle(t, BLUE_PERIOD));
export const sunPulse = t => Math.sin(Math.PI * cycle(t, SUN_PERIOD)) ** 1.5;

function makeLayer(createCanvas, width, height) {
  const canvas = createCanvas();
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// Keep masks cropped to the light region, with padding for the softest glow.
function prepareBlue(master, createCanvas) {
  const region = { x: 710, y: 35, width: 770, height: 590 };
  const layer = () => makeLayer(createCanvas, region.width, region.height);
  const source = layer();
  const sc = source.getContext('2d', { willReadFrequently: true });
  sc.drawImage(master, -region.x, -region.y, HERO_WIDTH, HERO_HEIGHT);
  const input = sc.getImageData(0, 0, region.width, region.height).data;
  const darkCore = layer();
  const blueCore = layer();
  const dc = darkCore.getContext('2d');
  const bc = blueCore.getContext('2d');
  const dim = dc.createImageData(region.width, region.height);
  const glow = bc.createImageData(region.width, region.height);

  for (let y = 108; y < 552; y++) {
    for (let x = 785; x < 1410; x++) {
      const i = ((y - region.y) * region.width + x - region.x) * 4;
      const r = input[i], g = input[i + 1], b = input[i + 2];
      const chroma = Math.min(g - r, b - r);
      const a = smooth(17, 58, chroma) * smooth(65, 147, Math.min(g, b));
      if (a === 0 || b < g - 25) continue;

      dim.data[i] = Math.round(r * .28);
      dim.data[i + 1] = Math.round(g * .19);
      dim.data[i + 2] = Math.round(b * .28);
      dim.data[i + 3] = Math.round(255 * Math.min(1, a * 1.25));
      glow.data[i] = 56;
      glow.data[i + 1] = 191;
      glow.data[i + 2] = 255;
      glow.data[i + 3] = Math.round(255 * Math.min(1, a * 1.32));
    }
  }

  dc.putImageData(dim, 0, 0);
  bc.putImageData(glow, 0, 0);
  const blur = px => {
    const canvas = layer();
    const context = canvas.getContext('2d');
    context.filter = 'blur(' + px + 'px)';
    context.drawImage(blueCore, 0, 0);
    return canvas;
  };
  return { region, darkCore, blueCore, blueNear: blur(3), blueFar: blur(10), blueAura: blur(22) };
}

function drawBlue(ctx, layers, time) {
  const { region, darkCore, blueCore, blueNear, blueFar, blueAura } = layers;
  const p = bluePulse(time);
  const draw = layer => ctx.drawImage(layer, region.x, region.y);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = BLUE_STRENGTH * (.88 * (1 - p));
  draw(darkCore);
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = BLUE_STRENGTH * p;
  draw(blueAura);
  draw(blueFar);
  draw(blueFar);
  draw(blueNear);
  draw(blueCore);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

function drawSun(ctx, time) {
  const p = cycle(time, SUN_PERIOD);
  const swell = sunPulse(time);
  const x = 1166 + 278 * p, y = 24 + (x - 1132) * .658;
  const a = SUN_STRENGTH * swell;

  // A slow tapered reflection aligned to the original sunlit edge.
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan(.658));
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = a * .68;
  ctx.save();
  ctx.scale(3.35, .67);
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, 48);
  halo.addColorStop(0, 'rgba(255,235,178,.95)');
  halo.addColorStop(.24, 'rgba(255,192,87,.55)');
  halo.addColorStop(.60, 'rgba(255,171,56,.16)');
  halo.addColorStop(1, 'rgba(255,171,56,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(-48, -48, 96, 96);
  ctx.restore();

  const rim = ctx.createLinearGradient(-99, 0, 99, 0);
  rim.addColorStop(0, 'rgba(255,228,167,0)');
  rim.addColorStop(.32, 'rgba(255,229,182,.34)');
  rim.addColorStop(.5, 'rgba(255,247,218,1)');
  rim.addColorStop(.72, 'rgba(255,225,164,.35)');
  rim.addColorStop(1, 'rgba(255,228,167,0)');
  ctx.globalAlpha = a * .86;
  ctx.fillStyle = rim;
  ctx.fillRect(-99, -2.8, 198, 5.6);
  ctx.restore();

  // Subtle warm reflection, restricted to the right of the composition.
  ctx.save();
  ctx.translate(1530, 120);
  ctx.rotate(-.64);
  ctx.scale(1.7, .58);
  ctx.globalAlpha = SUN_STRENGTH * (.14 + .24 * swell);
  ctx.globalCompositeOperation = 'screen';
  const rays = ctx.createRadialGradient(0, 0, 15, 0, 0, 195);
  rays.addColorStop(0, 'rgba(255,228,163,.80)');
  rays.addColorStop(.4, 'rgba(255,201,109,.42)');
  rays.addColorStop(1, 'rgba(255,181,70,0)');
  ctx.fillStyle = rays;
  ctx.fillRect(-195, -195, 390, 390);
  ctx.restore();
}

export function createLightRenderer(master, canvas, createCanvas) {
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) throw new Error('Canvas 2D unavailable');
  const layers = prepareBlue(master, createCanvas);

  return time => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, HERO_WIDTH, HERO_HEIGHT);
    ctx.drawImage(master, 0, 0, HERO_WIDTH, HERO_HEIGHT);
    drawBlue(ctx, layers, time);
    drawSun(ctx, time);
  };
}
