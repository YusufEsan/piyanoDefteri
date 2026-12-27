# homr'un beklediği modüllerin tarayıcıdaki karşılıkları. homr'un kendi kodu değişmez.
import sys, types, os
import numpy as np
from js import ORT, modelBytes
from pyodide.ffi import to_js

KIND = {'float32': 1, 'uint8': 2, 'int32': 6, 'int64': 7, 'bool': 9, 'float16': 10, 'float64': 11}
BACK = {v: np.dtype(k) for k, v in KIND.items()}

class OrtValue:
    def __init__(self, t): self.t = t
    @staticmethod
    def ortvalue_from_numpy(a, *_):
        a = np.ascontiguousarray(a)
        return OrtValue(ORT.tensor(KIND[a.dtype.name], to_js(list(a.shape)), to_js(a.reshape(-1).view(np.uint8) if a.size else np.zeros(0, np.uint8))))
    def numpy(self):
        r = ORT.read(self.t)
        return np.frombuffer(r.data.to_py(), BACK[r.type]).reshape(list(r.dims.to_py())).copy()
    def __del__(self): ORT.free(self.t)

class Binding:
    def __init__(self): self.i, self.o, self.r = {}, [], []
    def bind_cpu_input(self, n, a): self.i[n] = OrtValue.ortvalue_from_numpy(a)
    def bind_ortvalue_input(self, n, v): self.i[n] = v
    def bind_output(self, n, *_):
        if n not in self.o: self.o.append(n)
    def get_outputs(self): return self.r

class InferenceSession:
    def __init__(self, path, *_, **__): self.s = ORT.session(modelBytes(os.path.basename(path)))
    def io_binding(self): return Binding()
    def get_providers(self): return ['CPUExecutionProvider']
    def run_with_iobinding(self, iobinding): iobinding.r = self._go(iobinding.i, iobinding.o)
    def run(self, names, feeds): return [v.numpy() for v in self._go({k: OrtValue.ortvalue_from_numpy(a) for k, a in feeds.items()}, names or list(self.s.out.to_py()))]
    def _go(self, i, o): return [OrtValue(t) for t in ORT.run(self.s.h, to_js(list(i)), to_js([v.t for v in i.values()]), to_js(o)).to_py()]

def module(name, **k):
    m = sys.modules[name] = types.ModuleType(name); m.__dict__.update(k); return m
module('onnxruntime', InferenceSession=InferenceSession, OrtValue=OrtValue, get_available_providers=lambda: ['CPUExecutionProvider'], set_default_logger_severity=lambda n: None)
module('requests'); module('pypdfium2'); module('rapidocr', RapidOCR=None); module('rapidocr.utils'); module('rapidocr.utils.output', RapidOCROutput=None)

def oku(paths, clean, pdf):
    """Sayfaları okur, MusicXML döndürür. clean: temizle.py'nin kaynağı"""
    from homr import main as m
    from homr.autocrop import autocrop
    import cv2
    out = []
    for i, p in enumerate(paths):
        o = f'/tmp/nota{"_" + str(i) if i else ""}.png'
        if pdf: cv2.imwrite(o, autocrop(cv2.imread(p)))
        else:
            sys.argv = ['temizle.py', p, o]
            exec(compile(clean, 'temizle.py', 'exec'), {'__name__': '__main__'})
        os.remove(p); out.append(o)
    try:
        m.run_homr(out, m.ProcessingConfig(False, False, False, False, -1, False, True, False, False), m.XmlGeneratorArguments(False, None, None))
        with open('/tmp/nota.musicxml', encoding='utf-8') as f: return f.read()
    finally:
        for f in os.listdir('/tmp'):
            if f.startswith('nota'): os.remove('/tmp/' + f)
