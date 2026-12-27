# Koyu zeminli nota görüntüsünü (ekran görüntüsü) siyah-beyaz zemine çevirir: temizle.py girdi çıktı
import sys
from PIL import Image, ImageOps
im = Image.open(sys.argv[1]); im = ImageOps.exif_transpose(im)
if im.mode in ('RGBA', 'LA', 'P'):
    im = im.convert('RGBA'); bg = Image.new('RGBA', im.size, 'white'); bg.alpha_composite(im); im = bg
g = im.convert('L'); h = g.histogram(); n = 0; med = 0
for med, c in enumerate(h):
    n += c
    if n >= g.width * g.height / 2: break
if med < 110: im = ImageOps.autocontrast(ImageOps.invert(g), cutoff=(0, 40)).convert('RGB')
im.convert('RGB').save(sys.argv[2])
