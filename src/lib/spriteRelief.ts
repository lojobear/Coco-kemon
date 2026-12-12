/** Infer a closed pixel mesh from the silhouette's local cross-sections. */
export function buildSpriteVolume(rgba: ArrayLike<number>, width: number, height: number): Float32Array {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) ||
      width < 1 || height < 1 || width > 96 || height > 96 || rgba.length !== width * height * 4) {
    throw new Error('Unsupported sprite size.');
  }
  const mask = new Uint8Array(width * height);
  let left = width, right = -1, top = height, bottom = -1, opaque = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x;
    if (rgba[i * 4 + 3] < 128) continue;
    opaque++; mask[i] = 1;
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  if (!opaque) throw new Error('This image has no visible pixels.');
  if (opaque === width * height) throw new Error('Spin in 3D needs artwork with a transparent background.');
  // A transparent pixel ends a run in either direction. Holes, narrow
  // attachments and disconnected pieces each keep their own depth profile.
  const leftRun = new Uint8Array(mask.length);
  const topRun = new Uint8Array(mask.length);
  for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
    const i = y * width + x;
    if (!mask[i]) continue;
    leftRun[i] = 1 + (x > left ? leftRun[i - 1] : 0);
    topRun[i] = 1 + (y > top ? topRun[i - width] : 0);
  }
  const pitch = 1.7 / Math.max(right - left + 1, bottom - top + 1);
  const midX = (left + right + 1) / 2, midY = (top + bottom + 1) / 2;
  const bottomRun = new Uint8Array(width);
  const halfDepth = new Float32Array(mask.length);
  for (let y = bottom; y >= top; y--) {
    let rightRun = 0;
    for (let x = right; x >= left; x--) {
      const i = y * width + x;
      if (!mask[i]) {
        bottomRun[x] = rightRun = 0;
        continue;
      }
      bottomRun[x]++;
      rightRun++;
      // The depth of an elliptical section is proportional to the geometric
      // mean of the distances to its two ends, measured from the pixel center.
      const horizontal = Math.sqrt((leftRun[i] - .5) * (rightRun - .5));
      const vertical = Math.sqrt((topRun[i] - .5) * (bottomRun[x] - .5));
      halfDepth[i] = .9 * pitch * Math.min(horizontal, vertical);
    }
  }
  const depth = (x: number, y: number) => {
    return x < left || x > right || y < top || y > bottom ? 0 : halfDepth[y * width + x];
  };
  type V = [number, number, number];
  const mesh: number[] = [];
  for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
    const z = depth(x, y);
    if (!z) continue;
    const ix = (y * width + x) * 4;
    const frontColor: V = [rgba[ix] / 255, rgba[ix + 1] / 255, rgba[ix + 2] / 255];
    // Extend nearby paint onto the inferred surfaces. Favor interior colors
    // so the front's dark outline doesn't become a band around the model.
    const material: V = [0, 0, 0];
    let weight = 0;
    for (let row = Math.max(top, y - 2); row <= Math.min(bottom, y + 2); row++) {
      for (let col = Math.max(left, x - 2); col <= Math.min(right, x + 2); col++) {
        const index = row * width + col;
        const sampleWeight = halfDepth[index];
        weight += sampleWeight;
        for (let channel = 0; channel < 3; channel++) material[channel] += rgba[index * 4 + channel] * sampleWeight;
      }
    }
    for (let channel = 0; channel < 3; channel++) material[channel] /= 255 * weight;
    const quad = (a: V,b: V,c: V,e: V,n: V,color = material) => {
      for (const v of [a,b,c,a,c,e]) mesh.push(...v,...color,...n);
    };
    const a = (x - midX) * pitch, b = a + pitch, c = (midY - y) * pitch, e = c - pitch;
    quad([a,c,z],[a,e,z],[b,e,z],[b,c,z],[0,0,1],frontColor);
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
