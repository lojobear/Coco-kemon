import { BOARD_HEIGHT, BOARD_WIDTH, clampBoardTile } from './boardGeometry';
export interface PinnedTile {instanceId:string;x:number;y:number;pinned?:boolean}
type Point = {x:number;y:number};
type Size = {width:number;height:number};
type Occupied = Point & Partial<Size>;
type View = {scrollLeft:number;scrollTop:number;clientWidth:number;clientHeight:number};
export function withoutUnpinnedInputs<T extends PinnedTile>(items:readonly T[],ids:readonly string[]):T[]{
 const used=new Set(ids);return items.filter(item=>item.pinned||!used.has(item.instanceId));
}

/** Place a result near the inputs without moving or covering any surviving tile.
 * Prefer a visible opening. On a crowded board search outward before adding a row. */
export function craftResultPosition(preferred:Point, remaining:readonly Occupied[], size:Size={width:152,height:132}, view?:View|null):Point {
 const gap=8;
 const width=Math.max(1,size.width),height=Math.max(1,size.height);
 const {x,y}=clampBoardTile(preferred.x,preferred.y);
 const origin={x:Math.min(x,BOARD_WIDTH-width-8),y};
 const open=(p:Point, tiles:readonly Occupied[])=>tiles.every(tile=>
   p.x+width+gap<=tile.x || tile.x+(tile.width??width)+gap<=p.x ||
   p.y+height+gap<=tile.y || tile.y+(tile.height??height)+gap<=p.y);
 const search=(left:number,top:number,right:number,bottom:number)=>{
   if(left>right || top>bottom)return undefined;
   const nearby=remaining.filter(t=>t.x<right+width+gap && t.x+(t.width??width)+gap>left &&
     t.y<bottom+height+gap && t.y+(t.height??height)+gap>top);
   const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));
   const ox=clamp(origin.x,left,right),oy=clamp(origin.y,top,bottom);
   // Find the nearest legal y for each tile edge, without testing every x/y pair.
   const xs=new Set([ox,left,right]);
   nearby.sort((a,b)=>a.y-b.y);
   for(const t of nearby){
     xs.add(clamp(t.x-width-gap,left,right));xs.add(clamp(t.x+(t.width??width)+gap,left,right));
   }
   let best:Point|undefined, distance=Infinity;
   for(const x of xs){
     const dx=(x-origin.x)**2;if(dx>=distance)continue;
     let start=-Infinity,end=-Infinity;
     for(const t of nearby){
       if(x+width+gap<=t.x || t.x+(t.width??width)+gap<=x)continue;
       const low=t.y-height-gap,high=t.y+(t.height??height)+gap;
       if(low>=end){
         if(end>=oy)break;
         start=low;end=high;
       }else end=Math.max(end,high);
     }
     const ys=oy>start&&oy<end?[start,end]:[oy];
     for(const y of ys){
       const d=dx+(y-origin.y)**2;
       if(y>=top&&y<=bottom&&d<distance){best={x,y};distance=d;if(!d)return best;}
     }
   }
   return best;
 };
 const maxX=BOARD_WIDTH-width-8;
 if(view){
   const visible=search(Math.max(8,view.scrollLeft+gap),Math.max(8,view.scrollTop+gap),
     Math.min(maxX,view.scrollLeft+view.clientWidth-width-gap),view.scrollTop+view.clientHeight-height-gap);
   if(visible)return visible;
 }else if(open(origin,remaining))return origin;
 const floor=Math.max(BOARD_HEIGHT,origin.y+height+gap);
 for(const distance of [160,360,720]){
   const nearest=search(Math.max(8,origin.x-distance),Math.max(8,origin.y-distance),
     Math.min(maxX,origin.x+distance), Math.min(floor-height,origin.y+distance));
   if(nearest)return nearest;
 }
 // The board already grows vertically as tiles are added. Never stack a result on another tile.
 return {x:origin.x,y:remaining.reduce((bottom,t)=>Math.max(bottom,t.y+(t.height??height)+gap),origin.y)};
}
