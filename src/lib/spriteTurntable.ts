import { buildSpriteVolume } from './spriteRelief';

const vertex = `
attribute vec3 position;
attribute vec3 color;
attribute vec3 normal;
uniform vec2 angles;
uniform vec2 scale;
varying vec3 rgb;
vec3 rotate(vec3 v) {
  float a=angles.x, b=angles.y;
  vec3 p=vec3(cos(a)*v.x+sin(a)*v.z,v.y,-sin(a)*v.x+cos(a)*v.z);
  return vec3(p.x,cos(b)*p.y-sin(b)*p.z,sin(b)*p.y+cos(b)*p.z);
}
void main() {
  vec3 p=rotate(position);
  vec3 n=rotate(normal);
  float light=.68+.32*max(0.,dot(n,normalize(vec3(-.4,.8,1.6))));
  rgb=color*light;
  gl_Position=vec4(p.xy*scale, -p.z*.65, 1.-p.z*.18);
}`;
const fragment = `
precision mediump float;
varying vec3 rgb;
void main(){gl_FragColor=vec4(rgb,1.);}`;

export function spriteMeshFromImage(img: HTMLImageElement) {
  if (!img.naturalWidth || !img.naturalHeight) throw new Error('The sprite is still loading. Try again in a moment.');
  const canvas = document.createElement('canvas');
  const ratio = Math.min(1, 72 / Math.max(img.naturalWidth, img.naturalHeight));
  canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  if (!ctx) throw new Error('This browser cannot read sprite artwork.');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return buildSpriteVolume(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
}

export function createSpriteTurntable(canvas: HTMLCanvasElement, mesh: Float32Array) {
  const gl = canvas.getContext('webgl', {alpha: true, antialias: false, powerPreference: 'low-power'});
  if (!gl) throw new Error('3D is not available in this browser.');
  const program = gl.createProgram(), buffer = gl.createBuffer();
  if (!program || !buffer) throw new Error('Could not open the 3D viewer.');
  const compile = (kind: number, source: string) => {
    const s = gl.createShader(kind);
    if (!s) throw new Error('Could not open the 3D viewer.');
    gl.shaderSource(s, source); gl.compileShader(s);
    if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) {gl.deleteShader(s); throw new Error('This browser cannot render the 3D viewer.');}
    gl.attachShader(program, s); gl.deleteShader(s);
  };
  try {
    compile(gl.VERTEX_SHADER, vertex); compile(gl.FRAGMENT_SHADER, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error('This browser cannot render the 3D viewer.');
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.STATIC_DRAW);
    for (const [j,name] of ['position','color','normal'].entries()) {
      const loc=gl.getAttribLocation(program,name);
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc,3,gl.FLOAT,false,36,j*12);
    }
  } catch(e) { gl.deleteBuffer(buffer); gl.deleteProgram(program); throw e; }
  gl.enable(gl.DEPTH_TEST);
  const angles=gl.getUniformLocation(program,'angles'), scale=gl.getUniformLocation(program,'scale');
  return {
    draw(yaw: number, tilt: number, zoom: number) {
      const w=canvas.width,h=canvas.height;
      gl.viewport(0,0,w,h); gl.clearColor(0,0,0,0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(angles,yaw,tilt);
      gl.uniform2f(scale, Math.min(1,h/w)*zoom, Math.min(1,w/h)*zoom);
      gl.drawArrays(gl.TRIANGLES,0,mesh.length/9);
    },
    dispose() { gl.deleteBuffer(buffer); gl.deleteProgram(program); },
  };
}
