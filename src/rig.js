// Eli ekrana çizer: art/hand-source.png çizimi src/skin.js iskeletine göre bükülür (sol el aynalanır).
import url from './assets/hand.webp';
import { IW, IH, buildSkin, rigPose, skinPoint } from './skin.js';

const VS = `attribute vec2 p,t;uniform vec2 r;varying vec2 v;void main(){v=t;gl_Position=vec4(p.x/r.x*2.-1.,1.-p.y/r.y*2.,0,1);}`;
const FS = `precision mediump float;varying vec2 v;uniform sampler2D s;uniform vec3 c;uniform float m;void main(){vec4 q=texture2D(s,v);if(m>.5){gl_FragColor=vec4(0,0,0,q.a);return;}
vec3 k=q.rgb/max(q.a,.001);float sat=max(k.r,max(k.g,k.b))-min(k.r,min(k.g,k.b));float w=smoothstep(.8,.815,v.y)*(1.-smoothstep(.06,.12,sat));gl_FragColor=vec4(mix(k,k*c*1.25,w)*q.a,q.a);}`;

export class HandRig {
  constructor() { this.ready = false; const i = new Image(); i.onload = () => { try { this.build(i); } catch (e) { console.error('El çizimi hazırlanamadı', e); } }; i.src = url; }
  build(img) {
    const cv = this.cv = document.createElement('canvas'), gl = this.gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true });
    if (!gl) throw new Error('WebGL yok');
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.ready = false; }); cv.addEventListener('webglcontextrestored', () => this.gpu(img));
    const a = document.createElement('canvas'); a.width = IW; a.height = IH; const c = a.getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0); const px = c.getImageData(0, 0, IW, IH).data;
    const k = buildSkin((x, y) => px[(y * IW + x) * 4 + 3]); this.V = k.V; this.W = k.W;
    this.idx = new Uint16Array(k.tri.flat()); this.pos = new Float32Array(k.V.length * 2); this.gpu(img);
  }
  gpu(img) {
    const gl = this.gl, sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }, P = gl.createProgram();
    gl.attachShader(P, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(P); gl.useProgram(P);
    const buf = (n, d, u) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, u); const l = gl.getAttribLocation(P, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); return b; };
    buf('t', new Float32Array(this.V.flatMap(([x, y]) => [x / IW, y / IH])), gl.STATIC_DRAW); this.pb = buf('p', this.pos, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.idx, gl.STATIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    const c2 = gl.getExtension('EXT_texture_filter_anisotropic'); if (c2) gl.texParameteri(gl.TEXTURE_2D, c2.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const U = Object.fromEntries(['r', 'c', 'm'].map(n => [n, gl.getUniformLocation(P, n)])); this.u = n => U[n]; this.ready = true;
  }
  draw(g, mo, T, sp, v, color) {
    const R = rigPose(mo, T, sp, v), u = v.w, B1 = R.bones(1); if (!this.ready) return R.tips;
    const here = mo.presence(T, sp), off = (1 - here) * (v.bottom - v.y - v.h * .3); if (here < .002) return R.tips; // el aşağıdan gelir, aşağı çekilir
    const cv = this.cv, gl = this.gl, d = g.getTransform().a, H = Math.ceil((v.bottom - v.y) * d), W = Math.ceil(u * 15 * d), x0 = Math.round((R.ox - u * 7.5) * d); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const pass = (B, sx, sy, mode) => {
      const P = this.pos, V = this.V, w = this.W; for (let i = 0; i < V.length; i++) { const q = skinPoint(V[i], w[i], R, B); P[i * 2] = (q[0] + sx) * d - x0; P[i * 2 + 1] = (q[1] + sy + off - v.y) * d; }
      gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform2f(this.u('r'), W, H); gl.uniform1f(this.u('m'), mode); const n = parseInt(color.slice(1), 16); gl.uniform3f(this.u('c'), (n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, P); gl.drawElements(gl.TRIANGLES, this.idx.length, gl.UNSIGNED_SHORT, 0);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); if (mode) g.globalAlpha = .2; g.drawImage(cv, x0, Math.round(v.y * d)); g.restore();
    };
    pass(R.bones(0), u * (.13 + R.lift * .16), u * (.1 + R.lift * .05), 1); // gölge tuşta kalır
    pass(B1, 0, 0, 0);
    return R.tips;
  }
}
