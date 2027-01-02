const resources = {
  mesh: new URL('../../assets/scene/slate.bin', import.meta.url),
  slate: new URL('../../assets/scene/slate.webp', import.meta.url),
  surface: new URL('../../assets/scene/surface.png', import.meta.url),
};

export function decodeMesh(data) {
  const header = new DataView(data);
  const count = header.getUint32(0, true);
  const indexCount = header.getUint32(4, true);
  const end = 8 + count * 16;
  if (!count || !indexCount || indexCount % 3 || end + indexCount * 2 !== data.byteLength) {
    throw new Error('Invalid slate mesh');
  }
  const indices = new Uint16Array(data, end);
  if (indices.some(index => index >= count)) throw new Error('Invalid slate index');
  return { vertices: new Uint8Array(data, 8, count * 16), indices };
}

async function fetchAsset(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Scene asset unavailable');
  return response;
}

export async function loadAssets(signal) {
  const mesh = fetchAsset(resources.mesh, signal).then(async response => {
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    return decodeMesh(await new Response(stream).arrayBuffer());
  });
  const image = async url => {
    const response = await fetchAsset(url, signal);
    return createImageBitmap(await response.blob(), { colorSpaceConversion: 'none' });
  };
  const results = await Promise.allSettled([mesh, image(resources.slate), image(resources.surface)]);
  const close = () => results.forEach(result => result.value?.close?.());
  const error = results.find(result => result.status === 'rejected');
  if (error || signal.aborted) {
    close();
    throw error?.reason ?? signal.reason;
  }
  const [geometry, slate, surface] = results.map(result => result.value);
  return { geometry, slate, surface, close };
}
