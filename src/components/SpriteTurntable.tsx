import React, { useEffect, useRef, useState } from 'react';
import { createSpriteTurntable, spriteMeshFromImage } from '../lib/spriteTurntable';

const START = { yaw: .32, tilt: .16, zoom: .93 };
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export default function SpriteTurntable({ image, name }: { image: HTMLImageElement | null; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pose = useRef({ ...START });
  const repaint = useRef(() => {});
  const playing = useRef(false);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const [spin, setSpin] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [state, setState] = useState('Building 3D preview…');
  const [ready, setReady] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => { playing.current = spin; repaint.current(); }, [spin]);
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => { if(motion.matches) setSpin(false); };
    motion.addEventListener('change',change);
    return () => motion.removeEventListener('change',change);
  }, []);
  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    setReady(false); setState('Building 3D preview…');
    let frame = 0, previous = 0, closed = false;
    let renderer: ReturnType<typeof createSpriteTurntable> | undefined;
    let observer: ResizeObserver | undefined;
    const contextLost = (e: Event) => {e.preventDefault();cancelAnimationFrame(frame);frame=0;setReady(false);setState('3D paused because the graphics connection was lost.');};
    const draw = (now: number) => {
      frame = 0;
      if (!renderer || closed || document.hidden) {previous=0;return;}
      const p = pose.current;
      if (playing.current && !drag.current && previous) p.yaw += Math.min(50,now-previous)*.00055;
      renderer.draw(p.yaw,p.tilt,p.zoom);
      previous=now;
      if (playing.current && !drag.current) frame=requestAnimationFrame(draw);
    };
    const schedule = () => {
      if (!frame && renderer && !document.hidden) {previous=0;frame=requestAnimationFrame(draw);}
    };
    const resize = () => {
      const size = Math.max(1,Math.min(520,Math.round(node.clientWidth*window.devicePixelRatio)));
      if (node.width !== size || node.height !== size) {node.width=size;node.height=size;}
      schedule();
    };
    const recover = () => setRetry(n=>n+1);
    node.addEventListener('webglcontextlost',contextLost);
    node.addEventListener('webglcontextrestored',recover);
    document.addEventListener('visibilitychange',schedule);
    repaint.current=schedule;
    const build = async () => {
      try {
        if (!image) throw new Error('The sprite is still loading. Close and reopen the preview.');
        if (!image.complete) await image.decode();
        if (closed) return;
        renderer=createSpriteTurntable(node,spriteMeshFromImage(image));
        observer=new ResizeObserver(resize);observer.observe(node);resize();
        setReady(true);setState('');
      } catch(e) {
        if (!closed) setState(e instanceof DOMException && e.name === 'SecurityError'
          ? 'This artwork cannot be read by the 3D viewer. The original sprite is unchanged.'
          : e instanceof Error ? e.message : 'This sprite could not be opened in 3D.');
      }
    };
    void build();
    return () => {
      closed=true;cancelAnimationFrame(frame);observer?.disconnect();renderer?.dispose();
      node.removeEventListener('webglcontextlost',contextLost);
      node.removeEventListener('webglcontextrestored',recover);
      document.removeEventListener('visibilitychange',schedule);
      repaint.current=()=>{};
    };
  }, [image,retry]);
  const yaw = (amount: number) => { setSpin(false); pose.current.yaw+=amount; repaint.current(); };
  const zoom = (amount: number) => { pose.current.zoom=clamp(pose.current.zoom+amount,.55,1.45); repaint.current(); };
  return <section className="boop-turntable" aria-label={`${name} 3D preview`}>
    <h3>3D preview</h3>
    <p>Pixel relief from one image. The back mirrors the front.</p>
    <div className="boop-turntable-stage" data-ready={ready}>
      <canvas ref={canvas} width={320} height={320} aria-hidden="true"
        onPointerDown={e=>{
          if(!ready || !e.isPrimary || e.button!==0)return;
          drag.current={id:e.pointerId,x:e.clientX,y:e.clientY};
          e.currentTarget.setPointerCapture(e.pointerId);setSpin(false);
        }}
        onPointerMove={e=>{
          const d=drag.current;if (!d || d.id!==e.pointerId)return;
          pose.current.yaw+=(e.clientX-d.x)*.013;
          pose.current.tilt=clamp(pose.current.tilt+(e.clientY-d.y)*.009,-.8,.8);
          d.x=e.clientX;d.y=e.clientY;repaint.current();
        }}
        onLostPointerCapture={()=>{drag.current=null;}}
        onPointerCancel={()=>{drag.current=null;}}/>
      {state && <div role="status" className="boop-turntable-message">{state}</div>}
    </div>
    {ready && <div className="boop-turntable-controls" aria-label="3D preview controls">
      <button type="button" aria-pressed={spin} onClick={()=>setSpin(v=>!v)}>Auto-spin</button>
      <button type="button" aria-label="Rotate left" onClick={()=>yaw(-.28)}>←</button>
      <button type="button" aria-label="Rotate right" onClick={()=>yaw(.28)}>→</button>
      <button type="button" aria-label="Zoom out" onClick={()=>zoom(-.16)}>−</button>
      <button type="button" aria-label="Zoom in" onClick={()=>zoom(.16)}>+</button>
      <button type="button" onClick={()=>{pose.current={...START};repaint.current();}}>Reset view</button>
    </div>}
  </section>;
}
