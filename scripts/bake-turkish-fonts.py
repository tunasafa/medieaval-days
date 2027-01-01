# The letters Turkish needs beyond the game's own fonts: three small files, loaded only when such a letter is on screen.
#   Alegreya and IM Fell English SC have them all. Almendra lacks five, which are put together here from its
#   own letters and marks. Small capitals write i without its dot, so the Fell i gets one.
#   uv venv fonts && uv pip install --python fonts/bin/python fonttools brotli
#   fonts/bin/python scripts/bake-turkish-fonts.py <folder with Almendra-Bold.ttf Alegreya.ttf FellSC.ttf>
# All three: SIL Open Font License 1.1, from https://github.com/google/fonts (ofl/almendra, ofl/alegreya,
# ofl/imfellenglishsc). The changed ones carry another name, as the licence asks.
import sys
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.transformPen import TransformPen

SRC=Path(sys.argv[1]);OUT=Path(__file__).resolve().parent.parent/'assets/fonts'
def bounds(font,name):
    gs=font.getGlyphSet();p=BoundsPen(gs);gs[name].draw(p);return p.bounds
def build(font,code,name,parts,width):
    # parts: (glyph, scale, dx, dy)
    gs=font.getGlyphSet();pen=TTGlyphPen(None)
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    for g,s,dx,dy in parts:
        r=DecomposingRecordingPen(gs);gs[g].draw(r);r.replay(TransformPen(pen,(s,0,0,s,dx,dy)))
    glyph=pen.glyph();font['glyf'][name]=glyph;glyph.recalcBounds(font['glyf']);font['hmtx'][name]=(width,glyph.xMin)
    if name not in font.getGlyphOrder(): font.setGlyphOrder(font.getGlyphOrder()+[name])
    for t in font['cmap'].tables:
        if t.isUnicode(): t.cmap[code]=name
def save(font,chars,out,rename=None):
    if rename:
        for rec in font['name'].names:
            if rec.nameID in (1,3,4,6,16): rec.string=rename.replace(' ','') if rec.nameID==6 else rename
    o=subset.Options();o.flavor='woff2';o.layout_features=['kern'];o.hinting=False;o.name_IDs=['*'];o.glyph_names=False
    s=subset.Subsetter(o);s.populate(text=chars);s.subset(font);font.flavor='woff2';font.save(OUT/out);print(out,(OUT/out).stat().st_size)

f=TTFont(SRC/'Almendra-Bold.ttf');c=f.getBestCmap()
# Almendra has neither breve nor dot: the dot is half of its two-dot accent, the breve a bracket laid on its back.
def pick(font,name,keep):
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    r=DecomposingRecordingPen(font.getGlyphSet());font.getGlyphSet()[name].draw(r);out=[];n=-1
    for op in r.value:
        if op[0]=='moveTo': n+=1
        if n==keep: out.append(op)
    return out
def drawn(ops,m):
    from fontTools.pens.recordingPen import RecordingPen
    p=RecordingPen();t=TransformPen(p,m)
    for op,args in ops: getattr(t,op)(*args)
    b=BoundsPen(None);p.replay(b);return p,b.bounds
def compose(code,name,letter,ops,m,where):
    gs=f.getGlyphSet();pen=TTGlyphPen(None);base=c[ord(letter)]
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    r=DecomposingRecordingPen(gs);gs[base].draw(r);r.replay(pen)
    a=bounds(f,base);_,b=drawn(ops,m);dx=(a[0]+a[2])/2-(b[0]+b[2])/2;dy=a[3]+gap-b[1] if where=='top' else 0
    drawn(ops,(*m[:4],m[4]+dx,m[5]+dy))[0].replay(pen)
    g=pen.glyph();f['glyf'][name]=g;g.recalcBounds(f['glyf']);f['hmtx'][name]=(f['hmtx'][base][0],g.xMin)
    if name not in f.getGlyphOrder(): f.setGlyphOrder(f.getGlyphOrder()+[name])
    for t in f['cmap'].tables:
        if t.isUnicode(): t.cmap[code]=name
gap=(bounds(f,c[0xE4])[3]-bounds(f,c[ord('a')])[3])*.3
dot=pick(f,c[0xA8],0);bracket=pick(f,c[ord('(')],0);b=bounds(f,c[ord('(')]);wide=bounds(f,c[ord('g')]);k=(wide[2]-wide[0])*.62/(b[3]-b[1])
breve=(0,k*1.25,-k,0,0,0)     # a quarter turn: ( becomes a bowl
compose(0x11F,'gbreve','g',bracket,breve,'top');compose(0x11E,'Gbreve','G',bracket,breve,'top');compose(0x130,'Idotaccent','I',dot,(1,0,0,1,0,0),'top')
ced=pick(f,c[0xB8],0)
compose(0x15F,'scedilla','s',ced,(1,0,0,1,0,0),'foot');compose(0x15E,'Scedilla','S',ced,(1,0,0,1,0,0),'foot')
save(f,'ğĞşŞİ','almendra-tr.woff2','Medieval Days Display TR')
save(TTFont(SRC/'Alegreya.ttf'),'ğĞşŞİ','alegreya-tr.woff2')
f=TTFont(SRC/'FellSC.ttf');c=f.getBestCmap();I=bounds(f,c[ord('I')]);D=bounds(f,c[0x130]);i=bounds(f,c[ord('i')]);print('Fell i',i,'I',I,'İ',D,'ı',bounds(f,c[0x131]))
k=i[3]/I[3]
if D[3]>I[3] and i[3]<I[3]*1.02 :
    d=c.get(0x2D9);m=bounds(f,d);print('dot',m);base=c[0x131]
    b=bounds(f,base);build(f,0x69,'i.turkish',[(base,1,0,0),(d,.95,(b[0]+b[2])/2-(m[0]+m[2])/2*.95,b[3]+(D[3]-I[3])*.3-m[1]*.95)],f['hmtx'][base][0])
save(f,'ğĞşŞıİiçÇöÖüÜâîû','fell-tr.woff2','Medieval Days Caps TR')
