/** Classic sprite polishing. Mutates RGB only; preserves the exact alpha mask. */
type RGB = readonly [number, number, number];

export const MASTER_PALETTE: readonly RGB[] = [
  '171724','242439','38384d','505267','6f7389','8f96a8','b5becc','d8dce5','f4f1ef',
  '3b2226','692f36','963e46','c34c52','e66664','f68c80','ffb4a2','ffdbbe',
  '382321','673a2a','92502e','b56836','d68640','eba44f','ffc366','ffde90','fff1b5',
  '353222','595231','7d6c43','a88d57','c7a970','e6c891','f6e1b5','fff4d5',
  '173327','235139','326c44','448951','5aa95f','7cc975','a9e092','d4efbc',
  '103139','17505a','1d6d76','2d8c93','42aeb0','67cbc5','99e3da','cff3e9',
  '172c4a','213e69','30578d','4579b7','619ad4','87b9ec','b4d7f8','d9edff',
  '2c2344','493261','644380','8458a3','a774c4','c995df','e5b7ee','f5d7f4',
  '43263d','693950','92536a','b96983','df91a5','f9bac6','ffdee2',
].map(hex => [parseInt(hex.slice(0,2),16), parseInt(hex.slice(2,4),16), parseInt(hex.slice(4,6),16)] as const);

export const SPRITE_REFINEMENT = { masterPaletteTolerance: 16, maxColors: 48 } as const;
export const SPRITE_BEST_OF = { extraCandidates: 2, minAcceptableScore: 75 } as const;
const OPAQUE = 128;

export function colorDelta(a: RGB, b: RGB): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function isKeyLike([r,g,b]: RGB): boolean {
  // Catch saturated magenta key residue without banning ordinary pink art.
  return r >= 180 && b >= 165 && Math.abs(r-b) <= 85 && g < Math.min(r,b)*0.35;
}

const pack = (r: number, g: number, b: number) => (r << 16) | (g << 8) | b;
const unpack = (color: number): RGB => [color >> 16, (color >> 8) & 255, color & 255];
const luminance = (r: number, g: number, b: number) => .213*r + .715*g + .072*b;
const histogram = (data: Uint8ClampedArray) => {
  const colors = new Map<number, number>();
  for (let i=0; i+3<data.length; i+=4) {
    if (data[i+3] < OPAQUE) continue;
    const key = pack(data[i],data[i+1],data[i+2]);
    colors.set(key,(colors.get(key) ?? 0)+1);
  }
  return colors;
};
const byFrequency = (a: [number,number], b: [number,number]) => b[1]-a[1] || a[0]-b[0];

function applyColors(data: Uint8ClampedArray, map: ReadonlyMap<number,number>) {
  if (!map.size) return 0;
  let changed=0;
  for (let i=0;i+3<data.length;i+=4) {
    if (data[i+3] < OPAQUE) continue;
    const value = map.get(pack(data[i],data[i+1],data[i+2]));
    if (value === undefined) continue;
    data[i]=value>>16; data[i+1]=(value>>8)&255; data[i+2]=value&255;
    changed++;
  }
  return changed;
}

const paletteValues = MASTER_PALETTE.map(c=>pack(...c));
const paletteSet = new Set(paletteValues);

export function snapToMasterPalette(data: Uint8ClampedArray): {snapped: number} {
  const colors = histogram(data);
  const occupied = new Set([...colors.keys()].filter(color=>paletteSet.has(color)));
  const changes = new Map<number,number>();
  for (const [value] of [...colors].sort(byFrequency)) {
    if (paletteSet.has(value) || isKeyLike(unpack(value))) continue;
    const rgb=unpack(value);
    let best = -1, distance: number = Number.POSITIVE_INFINITY;
    for (let i=0;i<MASTER_PALETTE.length;i++) {
      const d=colorDelta(rgb,MASTER_PALETTE[i]);
      if (d<distance) { best=i; distance=d; }
    }
    const target=paletteValues[best];
    // Pin distinct highlights/shadows instead of collapsing two shades.
    if (distance > SPRITE_REFINEMENT.masterPaletteTolerance || occupied.has(target)) continue;
    occupied.add(target);
    changes.set(value,target);
  }
  return {snapped:applyColors(data,changes)};
}

const validDimensions = (data: Uint8ClampedArray, w: number, h: number) =>
  Number.isInteger(w) && Number.isInteger(h) && w > 0 && h > 0 && w*h*4 === data.length;

export function addInnerOutline(data: Uint8ClampedArray, w: number, h: number): number {
  if (!validDimensions(data,w,h)) return 0;
  const edge: number[] = [];
  let darkEdges=0, lit=0, total=0;
  for (let p=0;p<w*h;p++) {
    const i=p*4;
    if (data[i+3] < OPAQUE) continue;
    total++;
    const y=Math.floor(p/w), x=p%w;
    const light=luminance(data[i],data[i+1],data[i+2]);
    if (light >= 65) lit++;
    if (x>0 && x<w-1 && y>0 && y<h-1 &&
        data[i-4+3]>=OPAQUE && data[i+4+3]>=OPAQUE &&
        data[i-w*4+3]>=OPAQUE && data[i+w*4+3]>=OPAQUE) continue;
    edge.push(i);
    if (light < 65) darkEdges++;
  }
  if (total < 12 || lit < total*.45 || darkEdges >= edge.length*.5) return 0;
  let changed=0;
  for (const i of edge) {
    const light=luminance(data[i],data[i+1],data[i+2]);
    if (light < 65) continue;
    const factor=Math.min(.55,57/light);
    for (let c=0;c<3;c++) data[i+c]=Math.round(data[i+c]*factor);
    changed++;
  }
  return changed;
}

function nearestSafe(color: number, choices: Iterable<number>): number | undefined {
  const rgb=unpack(color);
  let best: number | undefined, dist=Infinity;
  for (const candidate of choices) {
    const delta=colorDelta(rgb,unpack(candidate));
    if (delta<dist) { best=candidate; dist=delta; }
  }
  return best;
}

export function limitColors(data: Uint8ClampedArray, maxColors: number = SPRITE_REFINEMENT.maxColors): number {
  if (!Number.isFinite(maxColors) || maxColors < 1) return 0;
  const ordered=[...histogram(data)].sort(byFrequency);
  const keep=new Set(ordered.filter(([c])=>!isKeyLike(unpack(c))).slice(0,Math.floor(maxColors)).map(([value])=>value));
  if (ordered.length && !keep.size) keep.add(pack(139,71,120));
  const changes=new Map<number,number>();
  for (const [color] of ordered) {
    if (keep.has(color)) continue;
    const target=nearestSafe(color,keep);
    if (target!==undefined) changes.set(color,target);
  }
  return applyColors(data,changes);
}

export function refineGeneratedSprite(data: Uint8ClampedArray, w: number, h: number) {
  if (!validDimensions(data,w,h)) return {snapped:0, outlined:0, merged:0};
  const {snapped}=snapToMasterPalette(data);
  const outlined=addInnerOutline(data,w,h);
  const merged=limitColors(data,SPRITE_REFINEMENT.maxColors);
  return {snapped,outlined,merged};
}

export function scoreSprite(data: Uint8ClampedArray, w: number, h: number): { score:number; reasons:string[] } {
  if (!validDimensions(data,w,h)) return {score:0,reasons:['invalid dimensions']};
  const colors=histogram(data);
  if (!colors.size) return {score:0,reasons:['empty sprite']};
  const total=w*h, mask=new Uint8Array(total), work=new Int32Array(total);
  let x0=w,y0=h,x1=-1,y1=-1,filled=0,magenta=0;
  for (let i=0;i<total;i++) {
    const p=i*4;
    if (data[p+3] < OPAQUE) continue;
    const x=i%w,y=Math.floor(i/w);
    mask[i]=1; filled++;
    x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y);
    if (isKeyLike([data[p], data[p+1], data[p+2]])) magenta++;
  }
  let largest=0;
  for (let i=0;i<total;i++) {
    if (!mask[i]) continue;
    mask[i]=0; work[0]=i;
    let head=0,tail=1;
    const add=(p:number)=>{ if (mask[p]) { mask[p]=0; work[tail++]=p; } };
    while (head<tail) {
      const p=work[head++],x=p%w;
      if (x>0) add(p-1);
      if (x<w-1) add(p+1);
      if (p>=w) add(p-w);
      if (p<total-w) add(p+w);
    }
    largest=Math.max(largest,tail);
  }
  const reasons:string[]=[];
  let score=100;
  const deduct=(amount:number,reason:string)=>{ score-=amount; reasons.push(reason); };
  if (filled/total < .04) deduct(40,'too small');
  if (filled/total > .88) deduct(45,'insufficient transparent margins');
  const wide=x1-x0+1, tall=y1-y0+1;
  if (wide/w > .4 && tall/h > .4 && filled/(wide*tall) > .92) deduct(35,'solid slab or tile');
  let dominant=0;
  for (const count of colors.values()) dominant=Math.max(dominant,count);
  if (filled/total > .06 && (colors.size <= 2 || dominant/filled > .92)) deduct(32,'flat blob');
  if (largest/filled < .62) deduct(45,'scattered fragments');
  if (magenta/filled > .015) deduct(45,'magenta contamination');
  return {score:Math.max(0,score),reasons};
}

/** Optional best-of: always keep the best completed image, never retry a
 * rejected provider request, and ask for extras only after a weak first image. */
export async function chooseSpriteCandidate(
  first: () => Promise<{ data:string; score:number }>,
  alternate?: (attempt:number) => Promise<{ data:string; score:number }>,
): Promise<string> {
  // Provider failures on the first attempt propagate without consuming more calls.
  const initial = await first();
  let best = initial;
  if (!alternate) return best.data;
  for (let attempt=1; attempt<=SPRITE_BEST_OF.extraCandidates && best.score<SPRITE_BEST_OF.minAcceptableScore; attempt++) {
    try {
      const candidate=await alternate(attempt);
      if (candidate.data && (!best.data || candidate.score>best.score)) best=candidate;
    } catch {
      // Budget, rate limit, or render failure: retain the best available image.
      break;
    }
  }
  return best.data;
}
