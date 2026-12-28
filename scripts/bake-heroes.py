# Portraits for the kingdom cards of the New game screen. They are invented people, painted by
# the open image model Z-Image-Turbo (Apache 2.0), which runs on an Apple computer:
#   uv venv heroes && uv pip install --python heroes/bin/python mflux
#   heroes/bin/python scripts/bake-heroes.py <folder for the big pictures> [people...]
# Pictures that are already in the folder are only cut and graded again.
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageEnhance, ImageFilter

MODEL = 'mflux-community/z-image-turbo-mflux-q4'
SEEDS = {'kingdom': 23, 'emirate': 11, 'iron-host': 11, 'night-court': 11, 'warlike-clan': 23}
LOOK = " Head-and-shoulders portrait, the head fills the upper half of the frame, entire headgear inside the frame, facing the camera in slight three-quarter view, looking into the lens. Hyperrealistic photograph, 85mm lens, f/2, eye-level, warm key light from the upper left, crisp rim light on the other side, visible skin pores, real weathered metal, stitched cloth and leather, fine scratches, cinematic historical epic film still, natural colour grading, extremely detailed, sharp focus on the eyes. No text, no watermark."
PEOPLE = {
'kingdom':"A noble medieval knight, a battle-hardened man of forty with short brown hair, trimmed beard and steel-blue eyes, wearing a polished steel great bascinet with the visor raised, a small golden rising sun on the brow and a short turquoise feather plume, wide empty sky above the plume, gleaming plate pauldrons, and a turquoise and cream surcoat with a golden rising sun. Behind him, softly blurred, a medieval Flemish palace with stepped gables, steep roofs of glazed turquoise and cream tiles laid in diamonds, and a tall square stone belfry, at sunrise.",
'emirate':"A proud desert emir and cavalry commander, a man of forty-five with deep brown skin, dark kohl-lined eyes and a full black beard, wearing a large white silk turban wrapped round a pointed steel helmet, pinned with a gold brooch holding a green emerald and a white feather, gilded fine ring-mail, and a deep green silk cloak with gold embroidery. Behind him, softly blurred, a walled medieval desert palace of pale sandstone with half-round wall towers, a tall pointed portal of striped stone, a ribbed green dome and palms, in golden evening haze.",
'iron-host':"A stern armoured mountain general, a man of fifty with a weathered face, narrow dark eyes, thin grey moustache and short beard, wearing a black lacquered iron war helmet with a tall blade-shaped golden crest and a riveted neck guard, dark steel lamellar armour laced with crimson cords, and golden shoulder plates. Behind him, softly blurred, a fortress cut into a grey mountain, with heavy dark iron-plated roofs and orange forge light glowing from tall slits, in cold morning mist.",
'night-court':"A mysterious gothic assassin of a vampire court, a pale ageless woman with sharp cheekbones, violet eyes and dark lips, black hair falling from under a deep black velvet hood edged with silver embroidery, a half mask of white porcelain with a thin violet stripe covering one side of her face, a high black collar and a silver raven brooch with an amethyst. Behind her, softly blurred, a black castle with thin spires and violet lit windows under a full moon at night, cold moonlight and violet rim light.",
'warlike-clan':"A fierce northern clan chieftain, a huge man of forty-five with a long braided red beard, bare clean nose without jewellery, a scar across one cheek, wearing a plain rounded iron Viking helmet of the tenth century with a riveted brow band and a straight iron nose bar, no horns, both blue eyes clearly visible, a thick brown bear-fur mantle over a mail shirt and an amber yellow wool cloak with a round bronze brooch. Behind him, softly blurred, a long Viking hall with a curved shingled roof and crossed carved dragon heads on the gable, smoke and a pine forest in overcast evening light.",
}


def paint(people, folder):
    from mflux.models.z_image import ZImageTurbo
    model = ZImageTurbo(model_path=MODEL)
    for name in people:
        model.generate_image(seed=SEEDS[name], prompt=PEOPLE[name] + LOOK, num_inference_steps=9, width=1024, height=1152).image.save(folder / f'{name}.png')


# One light for all five: a little more contrast, and darkness gathering at the edges and the foot.
def finish(picture):
    picture = picture.convert('RGB').resize((640, 720), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.2, 50, 2))
    picture = ImageEnhance.Color(ImageEnhance.Contrast(picture).enhance(1.08)).enhance(1.06)
    shade = Image.new('L', picture.size)
    w, h = picture.size
    shade.putdata([int(255 * max(0.3, 1 - 0.55 * max(0, ((x / w - 0.5) ** 2 * 2.6 + (y / h - 0.42) ** 2 * 2.2) - 0.16) - 0.5 * max(0, y / h - 0.78) * 2)) for y in range(h) for x in range(w)])
    return ImageChops.multiply(picture, Image.merge('RGB', [shade] * 3))


if __name__ == '__main__':
    folder, people = Path(sys.argv[1]), sys.argv[2:] or list(PEOPLE)
    folder.mkdir(parents=True, exist_ok=True)
    missing = [name for name in people if not (folder / f'{name}.png').exists()]
    if missing:
        paint(missing, folder)
    for name in people:
        finish(Image.open(folder / f'{name}.png')).save(Path(__file__).parent.parent / f'assets/ui/civ-{name}.webp', quality=88, method=6)
