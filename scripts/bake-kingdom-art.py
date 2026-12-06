#!/usr/bin/env python3
"""Bake original Kingdom voxel scenery and direction/action sheets with Pillow."""

import math
import random
import runpy
from pathlib import Path

from PIL import Image, ImageColor, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets' / 'art'
BAKER = runpy.run_path(str(Path(__file__).with_name('bake-forma-stack.py')))
PITCH = 60
YAW = 25
CELL = 40
STONE = '#aba48a'
LIMESTONE = '#ccc3a3'
MORTAR = '#80785f'
IVORY = '#dfcda0'
TIMBER = '#4b3529'
OAK = '#9b6843'
GOLD = '#d5a252'
ROOF = '#397270'
EAVE = '#274f50'
SLATE = '#548985'
CLOTH = '#347b77'
RUST = '#873f38'
IRON = '#788a8a'
STEEL = '#b2bdaf'
SKIN = '#c99066'


class Volume(dict):
    def box(self, x, y, z, w, h, d, color):
        rgb = ImageColor.getrgb(color) if isinstance(color, str) else color
        for i in range(x, x + w):
            for j in range(y, y + h):
                for k in range(z, z + d):
                    self[i, j, k] = rgb

    def disk(self, x, y, z, radius, depth_ratio, color):
        rgb = ImageColor.getrgb(color) if isinstance(color, str) else color
        for dx in range(-radius, radius + 1):
            depth = math.ceil(radius * depth_ratio)
            for dz in range(-depth, depth + 1):
                if dx * dx + (dz / depth_ratio) ** 2 <= (radius + 0.3) ** 2:
                    self[x + dx, y, z + dz] = rgb


def masonry(v, x, y, z, w, h, d):
    v.box(x, y, z, w, h, d, STONE)
    for row in range(y + 1, y + h, 2):
        v.box(x, row, z + d - 1, w, 1, 1, LIMESTONE)
        v.box(x + w - 1, row, z, 1, 1, d, LIMESTONE)
        for dx in range((row % 4) + 2, w - 1, 4):
            v.box(x + dx, row, z + d - 1, 1, 1, 1, STONE)
    v.box(x - 1, y, z - 1, w + 2, 1, d + 2, MORTAR)


def roof(v, x, y, z, w, d, color=ROOF):
    for step in range((d + 1) // 2):
        v.box(x, y + step, z + step, w, 1, d - 2 * step, color if step else EAVE)
        if step and color == ROOF:
            for dx in range((step * 2) % 4, w, 4):
                v.box(x + dx, y + step, z + step, 1, 1, d - 2 * step, SLATE)
    v.box(x + 1, y + (d + 1) // 2, z + (d - 1) // 2, w - 2, 1, 1, EAVE)


def hall(v, x, y, z, w, h, d, stone=False, color=ROOF):
    if stone:
        masonry(v, x, y, z, w, h, d)
    else:
        v.box(x, y, z, w, h, d, IVORY)
        for bx in range(x, x + w, 4):
            v.box(bx, y + 1, z + d - 1, 1, h - 1, 1, TIMBER)
        v.box(x + w - 1, y + 3, z, 1, 1, d, OAK)
        v.box(x, y, z, w, 1, d, MORTAR)
    v.box(x + w // 2 - 1, y + 1, z + d - 1, 3, min(5, h - 1), 2, TIMBER)
    for bx in (x + 2, x + w - 4):
        v.box(bx, y + h - 4, z + d - 1, 2, 2, 1, '#283731')
        v.box(bx, y + h - 4, z + d, 2, 1, 1, GOLD)
    roof(v, x - 1, y + h, z - 1, w + 2, d + 2, color)


def banner(v, x, y, z, color=CLOTH):
    v.box(x, y, z, 1, 8, 1, TIMBER)
    v.box(x + 1, y + 4, z, 4, 3, 1, color)
    v.box(x + 2, y + 5, z, 1, 1, 1, GOLD)


def tower(v, x, z, y=0, width=8, height=13):
    masonry(v, x, y, z, width, height, width)
    v.box(x - 1, y + height, z - 1, width + 2, 2, width + 2, LIMESTONE)
    for dx in range(0, width + 1, 3):
        for dz in (0, width - 1):
            v.box(x + dx, y + height + 2, z + dz, 2, 2, 2, STONE)
    v.box(x + width // 2, y + height - 5, z + width - 1, 1, 3, 1, TIMBER)


def building(name):
    v = Volume()
    if name == 'townCenter':
        v.box(-26, 0, -20, 53, 1, 45, MORTAR)
        v.box(-25, 1, -19, 51, 1, 42, '#bbb08c')
        for y in range(-15, 23, 3):
            v.box(-5 + (y % 2), 2, y, 10, 1, 2, LIMESTONE)
        for x in (-23, 16):
            tower(v, x, -12, width=8, height=13)
            masonry(v, x + 1, 1, -7, 6, 6, 24)
        hall(v, -13, 1, -17, 26, 14, 14, stone=True)
        hall(v, -6, 14, -19, 12, 9, 10, stone=True)
        hall(v, 12, 1, -11, 12, 8, 12)
        hall(v, -23, 1, -7, 12, 8, 11)
        # Reuse the Forma work as the scale model for the courtyard entrance.
        parts = BAKER['read_parts'](ROOT / 'assets' / 'models' / 'medieval-gatehouse.glb')
        entrance = BAKER['voxelize'](parts, 0.21)
        v.update({(x, y + 1, z + 18): rgb for (x, y, z), rgb in entrance.items()})
        for x in (-25, 12):
            masonry(v, x, 1, 17, 13, 6, 5)
        banner(v, -3, 28, -12)
        return v
    if name == 'house':
        hall(v, -9, 0, -7, 18, 9, 13)
        hall(v, 4, 0, -5, 6, 5, 8, color='#817052')
        masonry(v, 3, 13, -3, 3, 5, 3)
    elif name == 'barracks':
        hall(v, -12, 0, -8, 24, 10, 14, stone=True)
        tower(v, 6, -7, width=6, height=9)
        banner(v, -8, 5, 8)
        v.box(-10, 0, 7, 18, 1, 8, '#bda879')
        for x in (-9, 6):
            v.box(x, 1, 10, 2, 4, 5, TIMBER)
            v.box(x, 3, 10, 2, 1, 5, GOLD)
    elif name == 'archeryRange':
        hall(v, -13, 0, -9, 15, 7, 9)
        v.box(-13, 0, 1, 27, 1, 13, '#ad8d58')
        for x in (-7, 0, 7):
            v.box(x, 1, 8, 1, 7, 1, TIMBER)
            v.box(x - 2, 3, 8, 5, 4, 2, IVORY)
            v.box(x - 1, 4, 10, 3, 2, 1, RUST)
        v.box(9, 1, -3, 2, 7, 6, OAK)
    elif name == 'craftery':
        hall(v, -11, 0, -10, 22, 8, 14)
        v.box(-9, 2, 4, 18, 1, 7, OAK)
        for x in (-8, 7):
            v.box(x, 0, 9, 1, 8, 1, TIMBER)
        roof(v, -10, 7, 3, 20, 8, '#a35f48')
        for x in (-6, -1, 5):
            v.box(x, 3, 6, 3, 2, 3, GOLD)
    elif name == 'blacksmith':
        hall(v, -10, 0, -8, 20, 9, 14, stone=True, color='#77665d')
        masonry(v, 3, 8, -5, 6, 12, 5)
        v.box(2, 20, -6, 8, 1, 7, MORTAR)
        v.box(-5, 1, 6, 9, 2, 5, MORTAR)
        v.box(-3, 3, 6, 5, 1, 4, '#e58d47')
        v.box(4, 1, 9, 5, 3, 2, IRON)
    elif name == 'university':
        hall(v, -15, 0, -8, 30, 11, 17, stone=True)
        masonry(v, -5, 4, 1, 10, 16, 11)
        for y, radius in enumerate((7, 7, 6, 6, 5, 4, 3, 2, 1), 20):
            v.disk(0, y, 7, radius, 0.88, SLATE if y % 3 == 0 else ROOF)
        v.box(0, 28, 7, 2, 3, 2, GOLD)
        for x in (-8, 8):
            banner(v, x, 4, 9, CLOTH)
        for step in range(3):
            v.box(-7, step, 14 - 2 * step, 15, 1, 2 + step * 2, LIMESTONE)
    elif name == 'navy':
        v.box(-12, 1, -10, 25, 1, 25, OAK)
        for z in range(-10, 15, 3):
            v.box(-12, 2, z, 25, 1, 1, TIMBER)
        hall(v, -11, 3, -9, 18, 7, 12)
        for x in (-11, 11):
            v.box(x, 0, 11, 2, 5, 2, TIMBER)
        banner(v, 8, 0, 11)
    return v


FOLIAGE = ('#354f3e', '#496347', '#627c49', '#7e9151', '#9caa60')


def tree(v, x, z, style, fruit=False):
    v.box(x - 1, 0, z - 1, 3, 12, 3, TIMBER)
    if style == 1:
        for y in range(5, 22):
            radius = max(1, 8 - (y - 5) // 2 + (y % 4 == 0))
            v.disk(x, y, z, radius, 0.85, FOLIAGE[1 + (y // 5) % 3])
    else:
        colors = FOLIAGE if style != 2 else ('#704d35', '#825d36', '#a97d42', '#bb9958', '#d2ad63')
        for i, (dx, dz, middle, size) in enumerate(((0, 0, 13, 8), (-4, -2, 15, 6), (4, 2, 11, 5), (0, 3, 16, 5))):
            for y in range(middle - 4, middle + 5):
                radius = max(1, size - (y - middle) ** 2 // 4)
                v.disk(x + dx, y, z + dz, radius, 0.84, colors[min(4, max(0, (y - 7) // 3))])
        if fruit:
            for dx, y, dz in ((-6, 14, 3), (0, 12, 8), (5, 14, 5), (1, 18, 6), (3, 17, 3)):
                v.box(x + dx, y, z + dz, 2, 2, 2, '#c06346')


def stone_outcrop(v, x, z, size, gold=False):
    palette = ('#555d58', '#707975', '#92968a', '#b0ae97')
    for y in range(size):
        radius = max(2, size + 2 - y // 2 - (max(0, y - size // 2)))
        v.disk(x + y // 4, y, z, radius, 0.72, palette[min(3, y * 4 // size)])
    if gold:
        v.box(x - 3, size - 2, z - 2, 3, 4, 3, '#ae753e')
        v.box(x - 2, size + 2, z - 1, 2, 1, 2, '#eac277')
        v.box(x + 3, size // 2, z + 2, 4, 3, 4, GOLD)


def scenery(name):
    v = Volume()
    if name in ('food3', 'tree1', 'tree2', 'tree3', 'wood1', 'wood2', 'wood3', 'wood4'):
        suffix = int(name[-1])
        tree(v, 0, 0, 0 if name == 'food3' else (suffix - 1) % 3, name == 'food3')
        if name == 'wood4':
            tree(v, -9, -4, 1)
    elif name.startswith(('stone', 'gold')):
        stone_outcrop(v, 0, -1, 8, name.startswith('gold'))
        stone_outcrop(v, -7, 3, 4)
        stone_outcrop(v, 6, 4, 5, name == 'gold2')
    elif name in ('food2', 'food4'):
        v.box(-11, 0, -7, 23, 1, 16, '#856744')
        color = '#b3a153' if name == 'food4' else '#81924f'
        for x in range(-9, 11, 4):
            v.box(x, 1, -6, 2, 1, 13, '#a38653')
            for z in range(-5, 8, 3):
                v.box(x, 2, z, 2, 2 + (x + z) % 2, 2, color)
    else:
        mushroom = name == 'food5'
        for i, (x, z, radius) in enumerate(((-5, 0, 5), (0, -3, 6), (5, 2, 4))):
            for y in range(1, 5):
                v.disk(x, y, z, radius - max(0, y - 2), 0.78, FOLIAGE[(i + y) % 3 + 1])
            if name == 'food1' or mushroom or name in ('bush2', 'bush4'):
                color = '#d7bb79' if mushroom else '#b7524b' if name == 'food1' else '#cbb577'
                v.box(x - 2, 4, z + 2, 2, 2, 2, color)
                v.box(x + 1, 5, z, 2, 1, 1, color)
    return v


def person(kind, frame):
    v = Volume()
    walk = (0, 2, 1, -2, -1, 0, 0, 0)[frame]
    work = (0, 0, 0, 0, 0, -2, 4, 2)[frame]
    villager = kind == 'villager'
    heavy = kind in ('warrior', 'axeman')
    for x, swing in ((-3, walk), (1, -walk)):
        v.box(x, 0, swing - 1, 3, 2, 4, TIMBER)
        v.box(x, 2, swing - 1, 2, 5, 3, '#72664e')
    tunic = {'villager': '#b69861', 'archer': '#6c7950', 'axeman': '#875743', 'crossbowman': '#825247'}.get(kind, CLOTH)
    v.box(-4, 6, -3, 9, 6, 6, tunic)
    v.box(-4, 7, -3, 9, 1, 7, TIMBER)
    v.box(-1, 7, 4, 2, 1, 1, GOLD)
    v.box(-4, 12, -3, 9, 2, 5, IVORY if villager else IRON)
    if heavy:
        v.box(-5, 11, -3, 11, 3, 6, IRON)
        v.box(-4, 13, 0, 9, 1, 3, STEEL)
    v.box(-3, 14, -2, 7, 5, 6, SKIN)
    v.box(-3, 15, 4, 1, 1, 1, TIMBER)
    v.box(2, 15, 4, 1, 1, 1, TIMBER)
    hat = {'villager': IVORY, 'militia': '#a77b51', 'archer': '#536e4a', 'axeman': '#99795d'}.get(kind, STEEL)
    v.box(-4, 18, -3, 9, 2, 8, hat)
    v.box(-3, 20, -2, 7, 2 + int(heavy), 6, hat)
    if kind == 'warrior':
        v.box(-1, 21, -2, 3, 3, 6, CLOTH)
    elif kind == 'axeman':
        v.box(-3, 22, -2, 7, 1, 2, IRON)
        v.box(-2, 22, 3, 6, 1, 1, LIMESTONE)
    v.box(-6, 9, -1 - walk, 2, 4, 3, IVORY if villager else CLOTH)
    v.box(5, 9, -1 + walk + work, 2, 4, 3, IVORY if villager else CLOTH)
    v.box(5, 8, walk + work, 2, 2, 3, SKIN)
    hand = walk + work + 1
    if villager:
        v.box(-3, 8, -5, 6, 5, 2, OAK)
        if frame >= 5:
            v.box(6, 8, hand - 1, 1, 8, 1, OAK)
            v.box(5, 14, hand - 1, 4, 2, 2, IRON)
    elif kind == 'archer':
        for y, dz in ((6, 0), (7, 1), (8, 2), (9, 3), (10, 3), (11, 3), (12, 2), (13, 1), (14, 0)):
            v.box(7, y, hand + dz, 2, 1, 1, GOLD)
        v.box(7, 6, hand, 1, 9, 1, OAK)
        v.box(-4, 9, -5, 3, 8, 3, TIMBER)
        v.box(-4, 17, -5, 3, 2, 2, IVORY)
    elif kind == 'crossbowman':
        v.box(3, 10, hand, 3, 2, 8, OAK)
        v.box(0, 11, hand + 4, 12, 2, 2, IRON)
        v.box(4, 12, hand + 2, 1, 1, 7, GOLD)
    else:
        v.box(6, 8, hand, 1, 8, 1, TIMBER)
        if kind == 'axeman':
            v.box(6, 12, hand, 5, 5, 3, STEEL)
            v.box(10, 12, hand - 1, 2, 5, 4, LIMESTONE)
        else:
            v.box(6, 11, hand, 1, 7, 1, STEEL)
            v.box(5, 10, hand, 3, 1, 1, GOLD)
            shield = CLOTH if heavy else OAK
            v.box(-9, 7, 1 - walk, 5, 7, 3, shield)
            v.box(-8, 6, 2 - walk, 3, 1, 2, shield)
            v.box(-7, 9, 4 - walk, 1, 4, 1, LIMESTONE)
            v.box(-8, 10, 4 - walk, 3, 1, 1, LIMESTONE)
    return v


def siege(kind, frame):
    v = Volume()
    v.box(-8, 3, -9, 17, 3, 19, TIMBER)
    v.box(-7, 6, -8, 15, 1, 17, OAK)
    for x in (-9, 8):
        for z in (-6, 6):
            for y in range(6):
                radius = 3 if y in (1, 2, 3, 4) else 2
                v.box(x, y, z - radius, 2, 1, radius * 2, OAK)
            v.box(x, 2 + frame % 2, z - 1, 2, 2, 2, IRON)
    if kind == 'catapult':
        v.box(-6, 6, 0, 13, 4, 2, LIMESTONE)
        v.box(-2, 7, -6, 4, 2, 13, OAK)
        pose = (0, 0, 0, 0, 0, 2, 6, 3)[frame]
        v.box(-2, 9, -5 + pose, 4, 4 + pose, 3, OAK)
        v.box(-3, 12 + pose, -6 + pose, 6, 2, 5, IRON)
    else:
        v.box(-2, 7, -6, 4, 3, 13, OAK)
        v.box(-9, 10, 4, 19, 2, 2, GOLD)
        v.box(-1, 11, -6 + (frame >= 6) * 3, 2, 1, 15, IRON)
    v.box(-6, 7, -8, 3, 3, 1, CLOTH)
    return v


def vessel(kind, frame):
    size = {'fishingBoat': (4, 9), 'transportSmall': (5, 10), 'transportLarge': (7, 13), 'warship': (7, 15)}
    radius, length = size[kind]
    v = Volume()
    for z in range(-length, length + 1):
        half = max(1, round(radius - (abs(z) / length) ** 3 * (radius - 1)))
        v.box(-half, 0, z, 2 * half + 1, 2, 1, TIMBER)
        v.box(-half, 2, z, 2 * half + 1, 2, 1, OAK)
        v.box(-half, 4, z, 1, 1, 1, GOLD)
        v.box(half, 4, z, 1, 1, 1, GOLD)
    if kind in ('transportLarge', 'warship'):
        v.box(-1, 4, -3, 2, 17, 2, TIMBER)
        for y in range(8, 19):
            half = 6 - abs(y - 13) // 2
            v.box(-half, y, -2 - (y % 3 == 0), 2 * half + 1, 1, 2, CLOTH if kind == 'warship' else IVORY)
        v.box(-1, 10, 0, 3, 7, 1, GOLD if kind == 'warship' else CLOTH)
        v.box(-3, 3, length - 5, 7, 3, 3, LIMESTONE if kind == 'warship' else OAK)
        if kind == 'warship':
            v.box(-2, 6, length - 5 + (frame >= 6), 5, 2, 5, IRON)
    else:
        if kind == 'fishingBoat':
            for z in (-5, -2, 1):
                v.box(-3, 4, z, 5, 1, 1, '#8f9b74')
        else:
            v.box(-4, 4, -4, 9, 3, 7, OAK)
        for x in (-radius - 3, radius - 1):
            v.box(x, 2 + frame % 3, (frame % 3) - 2, 5, 1, 1, IVORY)
        banner(v, 0, 1, -length + 2)
    return v


BUILDINGS = ('townCenter', 'house', 'barracks', 'archeryRange', 'craftery', 'blacksmith', 'university', 'navy')
SCENERY = ('food1', 'food2', 'food3', 'food4', 'food5', 'wood1', 'wood2', 'wood3', 'wood4',
           'stone1', 'stone2', 'gold1', 'gold2', 'tree1', 'tree2', 'tree3', 'bush1', 'bush2', 'bush3', 'bush4')
PEOPLE = ('villager', 'militia', 'warrior', 'axeman', 'archer', 'crossbowman')
SIEGE = ('catapult', 'ballista')
VESSELS = ('fishingBoat', 'transportSmall', 'transportLarge', 'warship')


def bake_objects():
    sheet = Image.new('RGBA', (96 * 6, 96 * math.ceil((len(BUILDINGS) + len(SCENERY)) / 6)))
    for i, name in enumerate(BUILDINGS + SCENERY):
        is_building = name in BUILDINGS
        voxels = building(name) if is_building else scenery(name)
        width = 93 if is_building else (44 if name.startswith('bush') else 54)
        sprite, _ = BAKER['render_sprite'](voxels, PITCH, YAW, width)
        sprite.thumbnail((94, 94), Image.Resampling.NEAREST)
        cell_x, cell_y = i % 6 * 96, i // 6 * 96
        x = cell_x + (96 - sprite.width) // 2
        y = cell_y + (96 - sprite.height) // 2
        sheet.alpha_composite(sprite, (x, y))
    sheet.save(OUT / 'valley-objects.png', optimize=True)


def outline(sprite):
    contour = sprite.getchannel('A').filter(ImageFilter.MaxFilter(3))
    silhouette = Image.new('RGBA', sprite.size, '#3c3a2f')
    silhouette.putalpha(contour)
    silhouette.alpha_composite(sprite)
    return silhouette


def bake_units():
    all_types = PEOPLE + SIEGE + VESSELS
    sheet = Image.new('RGBA', (CELL * 8, CELL * len(all_types) * 8))
    for kind_index, kind in enumerate(all_types):
        for frame in range(8):
            if kind in PEOPLE:
                voxels, scale = person(kind, frame), 1.12 if kind in ('axeman', 'crossbowman') else 1.22
            elif kind in SIEGE:
                voxels, scale = siege(kind, frame), 1.04
            else:
                voxels, scale = vessel(kind, frame), 0.88 if kind == 'warship' else 0.96
            for facing in range(8):
                angle = math.tau * facing / 8
                yaw = math.degrees(math.atan2(-math.cos(angle), math.sin(angle) / math.sin(math.radians(PITCH))))
                sprite, _ = BAKER['render_sprite'](voxels, PITCH, yaw, CELL, (CELL, scale, 20, 24))
                sprite = outline(sprite)
                if facing == 2 and frame == 0:
                    sprite.crop(sprite.getbbox()).save(OUT / 'portraits' / f'{kind}.png', optimize=True)
                sheet.alpha_composite(sprite, (CELL * facing, CELL * (kind_index * 8 + frame)))
    sheet.save(OUT / 'kingdom-units.png', optimize=True)


def bake_ground():
    variants = (
        ('#697c49', '#627247', '#768b52', '#809454'),
        ('#5b6b46', '#526040', '#65754a', '#748554'),
        ('#a79568', '#9b875d', '#b3a276', '#bead81'),
        ('#857b65', '#726e5e', '#a69d82', '#bab18f'),
        ('#7b8952', '#71804d', '#8d9a5c', '#9cab67'),
        ('#b9ae83', '#aa9e77', '#c4b995', '#cfc398'),
        ('#af9767', '#9b815b', '#c0a877', '#c5ad7f'),
    )
    rng = random.Random(77621)
    atlas = Image.new('RGB', (64 * len(variants), 64))
    for index, (base, low, high, accent) in enumerate(variants):
        tile = Image.new('RGB', (64, 64), base)
        draw = ImageDraw.Draw(tile)
        for i in range(145):
            x, y = rng.randrange(64), rng.randrange(64)
            dx, dy = rng.randrange(1, 6), rng.randrange(1, 3)
            color = high if i % 3 == 0 else low
            for shift_x in (-64, 0, 64):
                for shift_y in (-64, 0, 64):
                    draw.rectangle((x + shift_x, y + shift_y, x + dx + shift_x, y + dy + shift_y), fill=color)
            if i % 11 == 0:
                draw.point((x, y), fill=accent)
        atlas.paste(tile, (64 * index, 0))
    atlas.save(OUT / 'valley-ground.png', optimize=True)


if __name__ == '__main__':
    (OUT / 'portraits').mkdir(parents=True, exist_ok=True)
    bake_objects()
    bake_units()
    bake_ground()
