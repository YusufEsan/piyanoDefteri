# art/hand-source.png (yeşil zemin) -> src/assets/hand.webp (saydam)
import numpy as np
from PIL import Image
im=np.asarray(Image.open('art/hand-source.png').convert('RGB')).astype(np.float32)
bg=np.median(np.concatenate([im[:60,:60].reshape(-1,3),im[:60,-60:].reshape(-1,3)]),0)
k=im[...,1]-np.maximum(im[...,0],im[...,2]); full=bg[1]-max(bg[0],bg[2])
a=1-np.clip((k-.06*full)/(.80*full),0,1)
a[a<.04]=0
c=(im-(1-a[...,None])*bg)/np.maximum(a[...,None],.05); c=np.clip(c,0,255)
c[...,1]=np.minimum(c[...,1],np.maximum(c[...,0],c[...,2]))
o=Image.fromarray(np.dstack([c,a*255]).astype(np.uint8),'RGBA').resize((864,1152),Image.LANCZOS)
o.save('src/assets/hand.webp',quality=90,method=6); print('bg',bg,o.size)
t=Image.new('RGBA',o.size,(233,237,247,255)); t.alpha_composite(o)
from PIL import ImageDraw
d=ImageDraw.Draw(t)
P=dict(T1=(365,895),T2=(645,512),T3=(864,432),T4=(1064,512),T5=(1305,718),K1=(575,1330),K2=(718,1092),K3=(905,1082),K4=(1075,1115),K5=(1195,1205))
for n,(x,y) in P.items(): d.ellipse((x/2-5,y/2-5,x/2+5,y/2+5),fill='red'); d.text((x/2+7,y/2-5),n,fill='blue')
t.convert('RGB').save('/private/tmp/claude-501/s/098004024280/scratchpad/rig.png')
