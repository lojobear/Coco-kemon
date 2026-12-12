/** Builds a small closed 3D relief from an RGBA pixel silhouette. The back is
 * mirrored art, not an inferred view of the original subject. */
export function buildSpriteRelief(rgba: ArrayLike<number>, width: number, height: number): Float32Array {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) ||
      width < 1 || height < 1 || width > 96 || height > 96 || rgba.length !== width * height * 4) {
    throw new Error('Unsupported sprite size.');
  }
  const d = new Uint16Array(width * height);
  let left = width, right = -1, top = height, bottom = -1, opaque = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x;
    if (rgba[i * 4 + 3] < 128) continue;
    opaque++; d[i] = x === 0 || y === 0 || x === width - 1 || y === height - 1 ? 1 : 128;
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  if (!opaque) throw new Error('This image has no visible pixels.');
  if (opaque === width * height) throw new Error('Spin in 3D needs artwork with a transparent background.');
  for (let y = 1; y < height; y++) for (let x = 1; x < width; x++) {
    const i = y * width + x;
    if (d[i]) d[i] = Math.min(d[i], 1 + d[i - 1], 1 + d[i - width]);
  }
  for (let y = height - 2; y >= 0; y--) for (let x = width - 2; x >= 0; x--) {
    const i = y * width + x;
    if (d[i]) d[i] = Math.min(d[i], 1 + d[i + 1], 1 + d[i + width]);
  }
  const span = Math.max(right - left + 1, bottom - top + 1);
  const pitch = 1.7 / span;
  const midX = (left + right + 1) / 2, midY = (top + bottom + 1) / 2;
  const depth = (x: number, y: number) => {
    const n = x < 0 || y < 0 || x >= width || y >= height ? 0 : d[y * width + x];
    return n ? Math.min(.21, .036 + (n - 1) * pitch * .62) : 0;
  };
  type V = [number, number, number];
  const mesh: number[] = [];
  for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
    const z = depth(x, y);
    if (!z) continue;
    const ix = (y * width + x) * 4;
    const color = [rgba[ix] / 255, rgba[ix + 1] / 255, rgba[ix + 2] / 255];
    const quad = (a: V,b: V,c: V,e: V,n: V) => {
      for (const v of [a,b,c,a,c,e]) mesh.push(...v,...color,...n);
    };
    const a = (x - midX) * pitch, b = a + pitch, c = (midY - y) * pitch, e = c - pitch;
    quad([a,c,z],[a,e,z],[b,e,z],[b,c,z],[0,0,1]);
    quad([a,c,-z],[b,c,-z],[b,e,-z],[a,e,-z],[0,0,-1]);
    const exposed = (other: number, p: [number,number], q: [number,number], n: V) => {
      if (other >= z) return;
      if (!other) quad([...p,-z],[...q,-z],[...q,z],[...p,z],n);
      else {
        quad([...p,other],[...q,other],[...q,z],[...p,z],n);
        quad([...p,-z],[...q,-z],[...q,-other],[...p,-other],n);
      }
    };
    exposed(depth(x-1,y),[a,c],[a,e],[-1,0,0]);
    exposed(depth(x+1,y),[b,e],[b,c],[1,0,0]);
    exposed(depth(x,y-1),[b,c],[a,c],[0,1,0]);
    exposed(depth(x,y+1),[a,e],[b,e],[0,-1,0]);
  }
  return new Float32Array(mesh);
}
