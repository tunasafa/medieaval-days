# The start menu's art: six pictures, the sword and the title.
#
# The pictures and the sword are painted by the open image model Z-Image-Turbo (Apache 2.0) on an
# Apple computer: a small draft first, then the same scene again, larger and sharper, on top of it.
# The title is not painted. Its letters are the shapes of UnifrakturCook (j. 'mach' wust, SIL Open
# Font License 1.1, https://github.com/google/fonts/tree/main/ofl/unifrakturcook) raised into
# chiselled steel with a gold rim, and lit here.
#   uv venv menu && uv pip install --python menu/bin/python mflux scipy
#   menu/bin/python scripts/bake-menu.py title UnifrakturCook-Bold.ttf
#   menu/bin/python scripts/bake-menu.py paint <folder for the big pictures> [names...]
# A new run paints a new picture of the same scene, not the same picture again.
import sys
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw,ImageFilter,ImageFont

OUT=Path(__file__).resolve().parent.parent/'assets/ui/menu'
MODEL='mflux-community/z-image-turbo-mflux-q4'
PICTURES={
'review':(23,'A mighty medieval king reviews his army in a colossal ancient stone arena at golden hour. On the right, in the near foreground and in sharp focus, the king stands on a high stone royal balcony, seen from the side in profile, a stern grey-bearded man of sixty with a heavy gold crown, ermine collar and long crimson and gold robe over plate armour, his right arm stretched out with an open bare hand, five fingers clearly visible, greeting the troops, two armoured guards with tall halberds behind him. Far below him, filling the entire sandy arena floor, thousands of soldiers march past in perfect huge square formations, polished helmets, long spears held upright, hundreds of blue and gold banners, rows of armoured cavalry, dust glowing in the light. All around rise gigantic curved stone tiers packed with tens of thousands of cheering people, long heraldic banners hanging from the arches, petals drifting through the air, enormous shafts of low sunlight cutting through dust and smoke. Overwhelming scale, triumph and power. The left third of the picture is in deep dark shadow of the arena wall. Hyperrealistic photograph, cinematic historical epic film still, natural colour grading, deep rich shadows, real weathered materials with visible texture, extremely detailed. Wide panoramic framing. Early medieval world, untouched wild landscape.'),
'horizon':(11,'Telephoto photograph at sunrise from a castle wall: an endless medieval army fills the whole width of the picture from the left edge to the right edge, a dark sea of tens of thousands of warriors covering the hills and the horizon, packed shoulder to shoulder in an uneven, ragged, wild mass, countless spears like a forest, hundreds of tall crimson and black war banners waving, mounted knights, giant wooden siege towers and trebuchets rising out of the crowd as black silhouettes against a huge burning red-gold sun half risen behind them. Clouds of dust and smoke glowing orange, thousands of torches, crows circling in the sky. The army advances over rough wild heath with rocks and bushes and low blue mist. At the very bottom edge and right edge, close to the camera, dark weathered stone battlements and a bronze alarm bell with a torn royal blue pennant. Terrifying, overwhelming, epic scale. The warriors face the camera and advance towards the castle. Hyperrealistic photograph, cinematic historical epic film still, natural colour grading, deep rich shadows, real weathered materials with visible texture, extremely detailed. Wide panoramic framing. Early medieval world, untouched wild landscape.'),
'window':(11,'Inside a dark medieval great hall at sunrise. On the right side of the picture a gigantic round stained glass rose window glows with brilliant sunlight. In the centre of the window is a golden sun. Around it, in large round panes of thick hand-blown glass joined with black lead, five castles are pictured in stained glass: a castle with cobalt blue cone roofs on a rose-pink sky, a palace with golden domes on a bright turquoise sky, a crimson pagoda on an amber sky, a timber hall with dragon gables on a flame-red sky, and black spires with a white moon on a violet night sky. Broad beams of coloured light fall through dusty air down onto the worn stone floor and across an empty carved oak throne draped with a royal blue cloak, a steel sword leaning against its armrest. Heavy carved stone tracery around the glass. The whole left side of the picture is bare stone wall and columns in deep, dark, quiet blue shadow. Hyperrealistic photograph, cinematic historical epic film still, natural colour grading, deep rich shadows, real weathered materials with visible texture, fine scratches and dust, extremely detailed, sharp focus on the main subject. Wide panoramic framing.'),
'crown':(11,"Extreme close view of a master craftsman's table by candlelight on the right side of the picture: a large heavy medieval gold crown lies on dark oak, and its five tall points are five tiny exquisitely crafted castles of precious metal and enamel. The front point, largest and in sharp focus, is a silver castle with cobalt blue enamel cone roofs; beside it a palace with polished golden domes; a pagoda with crimson enamel upturned roofs; a dark bronze longhouse with dragon gables and green enamel; and black iron gothic spires set with small glowing amethysts. Engraved vines and a band of sapphires, rubies and pearls run round the crown. Warm candle flames, golden bokeh, fine scratches on the gold, scattered goldsmith's tools and gold dust. The whole left side of the picture is dark empty table and black-blue shadow. Hyperrealistic photograph, cinematic historical epic film still, natural colour grading, deep rich shadows, real weathered materials with visible texture, fine scratches and dust, extremely detailed, sharp focus on the main subject. Wide panoramic framing."),
'skydisc':(23,'On the right side of the picture hangs a precious enormous round medieval astronomical sky disc of carved wood, gold leaf and enamel, a painting of day and night: its left half is a warm golden dawn sky with small painted clouds, its right half a deep cobalt blue night sky with small gold stars and a silver crescent moon, and in its centre a large gilded sun with a calm human face and long rays. Its edge is a smooth, plain, polished, undecorated band of gilded bronze. In front of the disc on a carved oak ledge stand three large hand-carved, painted wooden statues close together, facing the viewer, in sharp focus, with visible chisel marks, cracked old paint and gold leaf: in the middle a knight in silver armour with a royal blue surcoat and a blue feather plume, resting both hands on a long sword; beside him a proud emir with a large white turban, a black beard and an orange silk cloak; on the other side a northern chieftain with a horned helmet, a red braided beard and a green cloak. Warm candlelight from below, one cool beam of dusty daylight from above. The whole left half of the picture is an empty, bare, dark old stone wall in deep quiet blue shadow. Hyperrealistic photograph, cinematic historical epic film still, natural colour grading, deep rich shadows, real weathered materials with visible texture, fine scratches and dust, extremely detailed, sharp focus on the main subject. Wide panoramic framing.'),
'tapestry':(11,'A grand medieval tapestry being woven on a huge old oak loom in a dark workshop, on the right side of the picture, seen close at a slight angle, thick wool and silk threads clearly visible. The richly coloured woven picture shows a shining golden sun with a calm face in the middle, a white castle with cobalt blue cone roofs beneath it, a palace with golden domes, a crimson pagoda, a black gothic castle under a silver moon, and a timber longhouse with dragon gables, among stylised trees, stags and flowers in deep blue, crimson, green and gold. The lower part is unfinished: hundreds of bare taut threads glow in the light, and loose strands of golden thread hang down to wooden bobbins and a basket of blue, red and gold wool. A single warm beam of window light with floating dust falls across the weave. The whole left half of the picture is an empty dark wooden room in deep quiet blue shadow. Hyperrealistic photograph, cinematic historical epic film still, natural colour grading, deep rich shadows, real weathered materials with visible texture, fine scratches and dust, extremely detailed, sharp focus on the main subject. Wide panoramic framing.'),
}
SWORD="Museum photograph of one single long medieval knight's sword lying perfectly horizontal, exactly side-on, the whole sword inside the frame, pointing to the right, on a pure solid black background. Battle-worn polished steel blade with a fuller and fine scratches, a straight dark steel crossguard with subtle gold inlay, dark leather wrapped grip, round pommel with a small engraved crown. Cold rim light from above, soft warm reflection. Nothing else in the picture, pure black empty background."


def paint(folder,names):
    from mflux.models.z_image import ZImageTurbo
    model=ZImageTurbo(model_path=MODEL);folder.mkdir(parents=True,exist_ok=True)
    def two(name,seed,prompt,small,big,keep):
        draft=folder/f'{name}-draft.png';final=folder/f'{name}.png'
        for path,(w,h),start in ((draft,small,None),(final,big,draft)):
            model.generate_image(seed=seed,prompt=prompt,num_inference_steps=9,width=w,height=h,image_path=start,image_strength=keep if start else None).image.save(path)
        return Image.open(final).convert('RGB')
    for name in names or [*PICTURES,'sword']:
        if name=='sword': cut(two(name,11,SWORD,(1536,384),(2560,640),.6)).save(OUT/'sword.webp',quality=90,method=6)
        else: two(name,*PICTURES[name],(1152,640),(1920,1088),.4).save(OUT/f'{name}.webp',quality=86,method=6)


# The sword lies on black: what is black from the edge inwards becomes clear.
def cut(picture,dark=22):
    a=np.asarray(picture).max(2);h,w=a.shape;m=Image.new('L',(w+2,h+2),0)
    m.paste(Image.fromarray(np.where(a<dark,0,255).astype('uint8')),(1,1));ImageDraw.floodfill(m,(0,0),128)
    k=Image.fromarray(np.where(np.asarray(m)==128,0,255).astype('uint8')).crop((1,1,w+1,h+1)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1))
    picture.putalpha(k);return picture.crop(k.point(lambda v:255 if v>100 else 0).getbbox())


def noise(sh,scales,seed):
    r=np.random.default_rng(seed);o=np.zeros(sh,'f4')
    for s,a in scales:
        n=blur(r.standard_normal(sh).astype('f4'),s);o+=a*n/n.std()
    return o
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def env(nx,ny,nz,rough):
    # what the metal mirrors: a warm sky above, a dark land line, a glow from below, a cool window right
    rx,ry,rz=2*nz*nx,2*nz*ny,2*nz*nz-1            # ry up
    w=rough
    L=lambda c,s:np.exp(-((ry-c[1])**2+(rx-c[0])**2)/(2*(s+w)**2))
    sky=smooth(-.05-w,.55+w,ry)
    base=.10+.62*sky
    c=np.stack([base*1.0,base*.97,base*.94],-1)
    for p,s,col,k in [((-.45,.72),.20,(1,.95,.84),1.5),((.5,.62),.13,(.86,.93,1),.9),((0,.02),.10,(1,.97,.92),.30),((-.2,-.75),.28,(1,.62,.30),.55),((.8,-.25),.18,(.55,.72,1),.45),((-.85,.0),.16,(1,.82,.55),.7)]:
        c+=(L(p,s)*k)[...,None]*np.array(col)
    return c
def title(text,font,out,W=3000,track=.012,ss=1.0):
    pad=170;size=600
    f=ImageFont.truetype(font,size);xs=[];x=0
    for ch in text: xs.append(x);x+=f.getlength(ch)+track*size
    k=(W-2*pad)/x;size=int(size*k);f=ImageFont.truetype(font,size)
    H=int(size*1.02)+2*pad;m=Image.new('L',(W,H*2),0);d=ImageDraw.Draw(m)
    for ch,a in zip(text,xs): d.text((pad+a*k,H*.4),ch,font=f,fill=255)
    bb=m.getbbox();m=m.crop((0,bb[1]-110,W,bb[3]+190));a=np.asarray(m,'f4')/255;H=a.shape[0]
    a=blur(a,1.6);ins=a>.5;dist=edt(ins)-edt(~ins)
    # rim, groove, blade
    R=.026*size;grow=R*.55;D=dist+grow                     # the rim stands a little outside the letter
    alpha=np.clip(D+.5,0,1)
    t=np.clip(D/R,0,1);rim=np.sin(np.pi*t)*R*.62
    inner=np.clip(D-R*1.12,0,None);cap=.075*size
    blade=np.where(inner<cap,inner*.80,cap*.80+(inner-cap)*.25)
    n1=noise(a.shape,[(2.2,.5),(9,1),(26,1.6)],3);n2=noise(a.shape,[(.9,1),(2,.6)],5)
    h=blur(rim+blade,1.3)
    steel=smooth(R*1.02,R*1.16,D)
    h=h+steel*n1*.42+(1-steel)*n1*.45
    r=np.random.default_rng(9);sc=Image.new('L',(W,H),0);dr=ImageDraw.Draw(sc)
    for _ in range(520):
        x,y,an,l=r.random()*W,r.random()*H,r.normal(.5,.5),r.random()**2*150+10;dr.line((x,y,x+np.cos(an)*l,y+np.sin(an)*l),fill=int(90+r.random()*165),width=int(1+r.random()*2))
    sc=blur(np.asarray(sc,'f4')/255,.8);h=h-steel*sc*1.0
    gy,gx=np.gradient(h);nx,ny=-gx,gy;nz=np.ones_like(h);q=np.sqrt(nx*nx+ny*ny+1);nx,ny,nz=nx/q,ny/q,nz/q
    c=env(nx,ny,nz,.10+.05*np.clip(n2,-1,1))
    yy=np.linspace(1,0,H)[:,None]
    st=c*np.array([.93,.97,1.04])*(.86+.05*np.clip(n1,-2,2))[...,None]
    gd=c**1.05*np.array([1.18,.76,.29])*1.12
    ao=.30+.70*smooth(0,R*.9,np.abs(D-R*1.09))              # dark groove between gold and steel
    face=(st*steel[...,None]+gd*(1-steel[...,None]))*ao[...,None]
    # body: the outline pushed back and down, seen from a little below
    dep=int(.105*size);cx,cy=W/2,-H*1.2;img=np.zeros((H,W,3),'f4');A=np.zeros((H,W),'f4')
    g2y,g2x=np.gradient(blur(dist,3));Y,X=np.mgrid[0:H,0:W].astype('f4')
    for i in range(dep,0,-1):
        z=1-i*.00016;sx=cx+(X-cx)/z;sy=(Y-i*.78)
        al=map_coordinates(alpha,[sy,sx],order=1);ux=-map_coordinates(g2x,[sy,sx],order=1);uy=-map_coordinates(g2y,[sy,sx],order=1)
        lit=.10+.16*np.clip(uy,0,1)+.34*np.clip(-ux,0,1)+.12*np.clip(ux,0,1)
        u=i/dep;band=1.75 if .10<u<.2 or .80<u<.90 else 1
        col=lit[...,None]*np.array([1.0,.60,.26])*band*(1.12-.8*u)
        img=img*(1-al[...,None])+col*al[...,None];A=A+(1-A)*al
    # contact shade under the face on the body
    img=img*(1-alpha[...,None])+face*alpha[...,None];A=A+(1-A)*alpha
    img=img/(1+.18*img);bl=np.clip(img-.95,0,None);img=img+blur(bl,[7,7,0])*1.2
    img=np.clip(img,0,1)**(1/1.25)
    # soft shadow so the letters stand off bright skies
    sh=blur(np.roll(A,16,0),14)*.62;T=A+(1-A)*sh
    rgb=np.where(T[...,None]>0,img*(A/np.maximum(T,1e-4))[...,None],0)
    o=Image.fromarray((np.dstack([np.clip(rgb,0,1),T])*255).astype('uint8'),'RGBA');o=o.crop(o.getchannel('A').point(lambda v:255 if v>3 else 0).getbbox())
    o.resize((2400,round(o.height*2400/o.width)),Image.LANCZOS).save(out,quality=90,method=6)


if __name__=='__main__':
    if sys.argv[1]=='title':
        from scipy.ndimage import distance_transform_edt as edt,gaussian_filter as blur,map_coordinates
        title('Medieval Days',sys.argv[2],OUT/'title.webp')
    else: paint(Path(sys.argv[2]),sys.argv[3:])
