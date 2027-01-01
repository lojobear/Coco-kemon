import { spriteStyleSize } from './spriteArtStyles';

/** The established 112px Classic Boop canvas.
 * Cached images and user uploads remain untouched. */
export const MINI_CANVAS_SIZE=112;
export const MINI_FOOTPRINT_WIDTH=76;
export const MINI_FOOTPRINT_HEIGHT=76;
export const MINI_FOOTPRINT_CENTER_X=56;
export const MINI_FOOTPRINT_BOTTOM=91;
export const MINI_MAX_OPAQUE_COLORS=48;

export interface AlphaBounds {left:number;top:number;right:number;bottom:number;width:number;height:number}
export function alphaBounds(data: Uint8ClampedArray,width:number,height:number):AlphaBounds|null {
  let left=width,top=height,right=-1,bottom=-1;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    if(data[(y*width+x)*4+3]<100)continue;
    left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);
  }
  return right<left?null:{left,top,right,bottom,width:right-left+1,height:bottom-top+1};
}
type Cluster={color:[number,number,number];count:number};
type Bucket={data:Cluster[]; min:[number,number,number];max:[number,number,number];total:number};
function box(values:Cluster[]):Bucket{
  const min:[number,number,number]=[255,255,255],max:[number,number,number]=[0,0,0];
  let total=0;
  for(const {color,count} of values) {
    total+=count;
    for(let channel=0;channel<3;channel++){min[channel]=Math.min(min[channel],color[channel]);max[channel]=Math.max(max[channel],color[channel]);}
  }
  return {data:values,min,max,total};
}
function distance(a:readonly number[],b:readonly number[]) {
  return 3*(a[0]-b[0])**2+4*(a[1]-b[1])**2+2*(a[2]-b[2])**2;
}
/** Weighted median cut, not "most common 8 RGB buckets": rare but important
 * colours (eyes, outlines, glowing accents) get their own palette regions.
 * A genuinely 8-colour hand-drawn subject retains those 8 exact colours. */
function spritePalette(data:Uint8ClampedArray, maxColors:number):number[][] {
  const histogram=new Map<number,Cluster>();
  for(let i=0;i<data.length;i+=4){
    if(data[i+3]<100)continue;
    const key=(data[i]<<16)|(data[i+1]<<8)|data[i+2];
    const previous=histogram.get(key);
    if(previous)previous.count++;
    else histogram.set(key,{color:[data[i],data[i+1],data[i+2]],count:1});
  }
  if(!histogram.size)return [];
  let boxes=[box([...histogram.values()])];
  while(boxes.length<maxColors){
    let selected=-1,score=0;
    for(let i=0;i<boxes.length;i++){
      const b=boxes[i],spread=Math.max(...b.max.map((v,k)=>v-b.min[k]));
      const weight=spread*Math.sqrt(b.total);
      if(b.data.length>1&&weight>score){selected=i;score=weight;}
    }
    if(selected<0)break;
    const current=boxes[selected];
    const channel=current.max.map((v,k)=>v-current.min[k])
      .reduce((best,v,i,all)=>v>all[best]?i:best,0);
    const entries=[...current.data].sort((a,b)=>a.color[channel]-b.color[channel]);
    let sum=0,split=0;
    while(split<entries.length-1&&sum<current.total/2)sum+=entries[split++].count;
    if(split<1||split>=entries.length)break;
    boxes.splice(selected,1,box(entries.slice(0,split)),box(entries.slice(split)));
  }
  return boxes.map(b=>{
    const sum=[0,0,0];
    for(const {color,count} of b.data)for(let c=0;c<3;c++)sum[c]+=color[c]*count;
    return sum.map(n=>Math.round(n/b.total));
  });
}
/** Reframe generated art to occupy the centre, preserve clear outlines and
 * reduce smooth image-model palettes to distinct handheld-style clusters.
 * No AI calls; the source raster is read only. */
function composeSpritePixels(pixels:Uint8ClampedArray,width:number,height:number,profile:{
  size:number; footprintWidth:number; footprintHeight:number; centerX:number; bottom:number; maxColors:number;
}):Uint8ClampedArray{
  const { size, footprintWidth, footprintHeight, centerX, bottom, maxColors } = profile;
  if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<=0||height<=0||pixels.length!==width*height*4)
    throw new Error('Invalid sprite pixels');
  const bounds=alphaBounds(pixels,width,height);
  if(!bounds||bounds.width<2||bounds.height<2)throw new Error('Generated sprite has no usable silhouette');
  const fit=Math.min(footprintWidth/bounds.width,footprintHeight/bounds.height);
  const w=Math.max(1,Math.min(footprintWidth,Math.round(bounds.width*fit)));
  const h=Math.max(1,Math.min(footprintHeight,Math.round(bounds.height*fit)));
  const left=Math.max(0,Math.round(centerX-w/2));
  const top=bottom-h;
  const output=new Uint8ClampedArray(size*size*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const srcX=Math.min(bounds.right,bounds.left+Math.floor((x+.5)*bounds.width/w));
    const srcY=Math.min(bounds.bottom,bounds.top+Math.floor((y+.5)*bounds.height/h));
    const a=(srcY*width+srcX)*4;
    if(pixels[a+3]<100)continue;
    const b=((top+y)*size+left+x)*4;
    output[b]=pixels[a];output[b+1]=pixels[a+1];output[b+2]=pixels[a+2];output[b+3]=255;
  }
  return mapSpritePalette(output, maxColors);
}

function mapSpritePalette(output: Uint8ClampedArray, maxColors: number) {
  const palette=spritePalette(output,maxColors);
  if(!palette.length)throw new Error('Generated sprite has no visible foreground');
  for(let i=0;i<output.length;i+=4) {
    if(output[i+3]===0)continue;
    const original=[output[i],output[i+1],output[i+2]];
    let chosen=palette[0],best=distance(original,chosen);
    for(let j=1;j<palette.length;j++){
      const d=distance(original,palette[j]);
      if(d<best){chosen=palette[j];best=d;}
    }
    output[i]=chosen[0];output[i+1]=chosen[1];output[i+2]=chosen[2];
  }
  return output;
}

export function composeMiniSpritePixels(pixels: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  return composeSpritePixels(pixels, width, height, {
    size: MINI_CANVAS_SIZE, footprintWidth: MINI_FOOTPRINT_WIDTH, footprintHeight: MINI_FOOTPRINT_HEIGHT,
    centerX: MINI_FOOTPRINT_CENTER_X, bottom: MINI_FOOTPRINT_BOTTOM, maxColors: MINI_MAX_OPAQUE_COLORS,
  });
}

export function composeStarterStylePixels(pixels: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  return composeSpritePixels(pixels, width, height, {
    size: 32, footprintWidth: 27, footprintHeight: 27, centerX: 16, bottom: 30, maxColors: 16,
  });
}

export function composePartyMenuPixels(pixels: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const size = spriteStyleSize('party');
  return composeSpritePixels(pixels, width, height, {
    size, footprintWidth: 24, footprintHeight: 24, centerX: size / 2, bottom: 28, maxColors: 15,
  });
}

export function composeOutlinedPixelSprite(pixels: Uint8ClampedArray, width: number, height: number, style: 'overworld' | 'collectible'): Uint8ClampedArray {
  const size = spriteStyleSize(style);
  const footprint = Math.round(size * (style === 'collectible' ? 0.82 : 0.78));
  const sprite = composeSpritePixels(pixels, width, height, {
    size, footprintWidth: footprint, footprintHeight: footprint,
    centerX: size / 2, bottom: Math.round((size + footprint) / 2), maxColors: style === 'collectible' ? 40 : 32,
  });
  const outlined = sprite.slice();
  // Extend the silhouette by one black pixel from the original alpha mask.
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const alpha = (y * size + x) * 4 + 3;
      if (sprite[alpha]) continue;
      if (sprite[alpha - 4] || sprite[alpha + 4] || sprite[alpha - size * 4] || sprite[alpha + size * 4]) {
        outlined.set([0, 0, 0, 255], alpha - 3);
      }
    }
  }
  return outlined;
}

export function composeMonsterMenuPixels(pixels: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const size = spriteStyleSize('monstermenu');
  return composeSpritePixels(pixels, width, height, {
    size, footprintWidth: 26, footprintHeight: 26, centerX: size / 2, bottom: 29, maxColors: 8,
  });
}

export function composeFurniStylePixels(pixels: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const size = spriteStyleSize('furni');
  const footprint = Math.round(size * 0.84);
  return composeSpritePixels(pixels, width, height, {
    size, footprintWidth: footprint, footprintHeight: footprint,
    centerX: size / 2, bottom: Math.round((size + footprint) / 2), maxColors: 64,
  });
}

/** Refine only freshly generated Arcade pixels. Work from an immutable mask so
 * new ink never expands into a second ring or bridges adjacent highlights. */
export function finishArcadePixels(pixels: Uint8ClampedArray, size: number): void {
  if (pixels.length !== size * size * 4) throw new Error('Invalid Arcade canvas.');
  const source = pixels.slice();
  const stride = size * 4;
  const offsets = [-stride, -4, 4, stride];
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const i = y * stride + x * 4;
      if (!source[i+3]) {
        pixels.fill(0, i, i+4);
        continue;
      }
      let neighbors = 0, red = 0, green = 0, blue = 0;
      for (const delta of offsets) {
        const j = i + delta;
        if (!source[j+3]) continue;
        neighbors++;
        red += source[j]; green += source[j+1]; blue += source[j+2];
      }
      // Restore contrast lost during minification. Limit the change around
      // metal glints and preserve neutral white, grey and black materials.
      if (neighbors) {
        const mean = (source[i] + 2*source[i+1] + source[i+2]) / 4;
        const local = (red + 2*green + blue) / (4*neighbors);
        const contrast = Math.max(-16, Math.min(16, (mean-local)*0.42));
        for (let c=0;c<3;c++) pixels[i+c] = source[i+c] + contrast + (source[i+c]-mean)*0.10;
      }
      pixels[i+3] = 255;
    }
  }
  // Reserve one colour for tiny glints that a weighted palette can merge away.
  mapSpritePalette(pixels, 95);
  for (let y = 2; y < size - 2; y++) {
    for (let x = 2; x < size - 2; x++) {
      const i = y * stride + x * 4;
      if (source[i+3]) {
        if (Math.min(source[i], source[i+1], source[i+2]) >= 245) pixels.fill(255, i, i+3);
        continue;
      }
      // Extend only bright, uninked edges. Preserve narrow openings and
      // leave existing dark outlines at their drawn thickness.
      if ((source[i-1] && source[i+7]) || (source[i-stride+3] && source[i+stride+3])) continue;
      for (const delta of offsets) {
        const j = i + delta;
        if (source[j+3] && source[j] + 2*source[j+1] + source[j+2] > 240) {
          pixels.set([38, 13, 45, 255], i);
          break;
        }
      }
    }
  }
}
