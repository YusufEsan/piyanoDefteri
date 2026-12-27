// onnxruntime'ın wasm çekirdeğini eşzamanlı çağırır (Python tarafı bekleyemez)
export async function ortOpen(base, threads, pool = 1) {
  const { default: make } = await import(/* @vite-ignore */ base + 'ort-wasm-simd-threaded.mjs'), w = await make({ numThreads: threads, locateFile: f => base + f }), str = new Map(), own = new Map();
  const fail = m => { const s = w.stackSave(), p = w.stackAlloc(8); w._OrtGetLastError(p, p + 4); const t = w.getValue(p + 4, '*'), e = t ? w.UTF8ToString(t) : ''; w.stackRestore(s); throw new Error(m + ': ' + e); };
  if (w._OrtInit(threads, 3)) fail('init');
  const cs = s => { if (!str.has(s)) { const n = w.lengthBytesUTF8(s) + 1, p = w._malloc(n); w.stringToUTF8(s, p, n); str.set(s, p); } return str.get(s); };
  return {
    session(u8) {
      const p = w._malloc(u8.length); w.HEAPU8.set(u8, p); const o = w._OrtCreateSessionOptions(99, pool, pool, 0, 0, 0, 0, 3, 0, 0, 0); if (!o) fail('options');
      const h = w._OrtCreateSession(p, u8.length, o); w._free(p); w._OrtReleaseSessionOptions(o); if (!h) fail('session');
      const s = w.stackSave(), q = w.stackAlloc(8); w._OrtGetInputOutputCount(h, q, q + 4); const ni = w.getValue(q, '*'), no = w.getValue(q + 4, '*'), names = [];
      for (let i = 0; i < ni + no; i++) { w._OrtGetInputOutputMetadata(h, i, q, q + 4); const n = w.getValue(q, '*'); names.push(w.UTF8ToString(n)); w._OrtFree(n); const m = w.getValue(q + 4, '*'); if (m) w._OrtFree(m); }
      w.stackRestore(s); return { h, in: names.slice(0, ni), out: names.slice(ni) };
    },
    tensor(type, dims, u8) {
      const p = w._malloc(Math.max(8, u8.length)); w.HEAPU8.set(u8, p); const s = w.stackSave(), d = w.stackAlloc(4 * Math.max(1, dims.length)); dims.forEach((v, i) => w.setValue(d + i * 4, v, 'i32'));
      const t = w._OrtCreateTensor(type, p, u8.length, d, dims.length, 1); w.stackRestore(s); if (!t) fail('tensor'); own.set(t, p); return t;
    },
    read(t) {
      const s = w.stackSave(), q = w.stackAlloc(16); if (w._OrtGetTensorData(t, q, q + 4, q + 8, q + 12)) fail('read');
      const type = w.getValue(q, 'i32'), data = w.getValue(q + 4, '*'), dp = w.getValue(q + 8, '*'), nd = w.getValue(q + 12, 'i32'), dims = []; let n = 1; for (let i = 0; i < nd; i++) { const v = w.getValue(dp + i * 4, 'i32'); dims.push(v); n *= v; }
      w._OrtFree(dp); w.stackRestore(s); const size = { 1: 4, 2: 1, 6: 4, 7: 8, 9: 1, 10: 2, 11: 8 }[type]; return { type, dims, data: w.HEAPU8.slice(data, data + n * size) };
    },
    free(t) { w._OrtReleaseTensor(t); const p = own.get(t); if (p) { w._free(p); own.delete(t); } },
    run(h, inN, inT, outN) {
      const s = w.stackSave(), a = w.stackAlloc(inN.length * 4), b = w.stackAlloc(inN.length * 4), c = w.stackAlloc(outN.length * 4), d = w.stackAlloc(outN.length * 4);
      inN.forEach((n, i) => { w.setValue(a + i * 4, cs(n), '*'); w.setValue(b + i * 4, inT[i], '*'); }); outN.forEach((n, i) => { w.setValue(c + i * 4, cs(n), '*'); w.setValue(d + i * 4, 0, '*'); });
      const e = w._OrtRun(h, a, b, inN.length, c, outN.length, d, 0); if (e) { w.stackRestore(s); fail('run'); } if (typeof e !== 'number') throw new Error('run eşzamanlı değil');
      const r = outN.map((_, i) => w.getValue(d + i * 4, '*')); w.stackRestore(s); return r;
    }
  };
}
