import React, { useEffect, useRef, useState } from 'react';
import { createSpriteTurntable, spriteMeshFromImage } from '../lib/spriteTurntable';

const START = { yaw: .32, tilt: .16, zoom: .93 };
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** Some mobile browsers omit the synthetic click immediately after a captured
 * canvas drag. Handle an unmoved touch release, retaining native keyboard/mouse clicks. */
function TurntableButton({activate, ...props}: Omit<React.ComponentProps<'button'>, 'onClick'> & {activate:()=>void}) {
  const touch = useRef<{id:number;x:number;y:number}|null>(null);
  const handled = useRef(false);
  return <button type="button" {...props}
    onPointerDown={event=>{
      handled.current=false;
      touch.current=event.isPrimary&&event.pointerType==='touch'
        ?{id:event.pointerId,x:event.clientX,y:event.clientY}:null;
    }}
    onPointerCancel={()=>{touch.current=null;}}
    onPointerUp={event=>{
      const start=touch.current;touch.current=null;
      if(!start||start.id!==event.pointerId||Math.hypot(event.clientX-start.x,event.clientY-start.y)>12)return;
      const box=event.currentTarget.getBoundingClientRect();
      if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)return;
      handled.current=true;activate();
    }}
    onClick={event=>{
      if(event.detail>0&&handled.current){handled.current=false;return;}
      activate();
    }}/>;
}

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
    let visibilityObserver: IntersectionObserver | undefined;
    let inView = typeof IntersectionObserver === 'undefined';
    const stopDrawing = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      previous = 0;
    };
    const contextLost = (e: Event) => {e.preventDefault();stopDrawing();setReady(false);setState('3D paused because the graphics connection was lost.');};
    const draw = (now: number) => {
      frame = 0;
      if (!renderer || closed || document.hidden || !inView) {previous=0;return;}
      const p = pose.current;
      if (playing.current && !drag.current && previous) p.yaw += Math.min(50,now-previous)*.00055;
      renderer.draw(p.yaw,p.tilt,p.zoom);
      previous=now;
      if (playing.current && !drag.current) frame=requestAnimationFrame(draw);
    };
    const schedule = () => {
      if (!frame && renderer && !document.hidden && inView) {previous=0;frame=requestAnimationFrame(draw);}
    };
    const resize = () => {
      const size = Math.max(1,Math.min(520,Math.round(node.clientWidth*window.devicePixelRatio)));
      if (node.width !== size || node.height !== size) {node.width=size;node.height=size;}
      schedule();
    };
    if (typeof IntersectionObserver !== 'undefined') {
      const minimumVisibleRatio = .001;
      visibilityObserver = new IntersectionObserver(entries => {
        inView = entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= minimumVisibleRatio);
        if (inView) schedule();
        else stopDrawing();
      }, { threshold: minimumVisibleRatio });
      visibilityObserver.observe(node);
    }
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
      closed=true;stopDrawing();observer?.disconnect();visibilityObserver?.disconnect();renderer?.dispose();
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
        onPointerUp={e=>{
          if (drag.current?.id!==e.pointerId) return;
          drag.current=null;
          if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
        }}
        onLostPointerCapture={()=>{drag.current=null;}}
        onPointerCancel={()=>{drag.current=null;}}/>
      {state && <div role="status" className="boop-turntable-message">{state}</div>}
    </div>
    {ready && <div className="boop-turntable-controls" aria-label="3D preview controls">
      <TurntableButton aria-pressed={spin} activate={()=>setSpin(v=>!v)}>Auto-spin</TurntableButton>
      <TurntableButton aria-label="Rotate left" activate={()=>yaw(-.28)}>←</TurntableButton>
      <TurntableButton aria-label="Rotate right" activate={()=>yaw(.28)}>→</TurntableButton>
      <TurntableButton aria-label="Zoom out" activate={()=>zoom(-.16)}>−</TurntableButton>
      <TurntableButton aria-label="Zoom in" activate={()=>zoom(.16)}>+</TurntableButton>
      <TurntableButton activate={()=>{setSpin(false);pose.current={...START};repaint.current();}}>Reset view</TurntableButton>
    </div>}
  </section>;
}
