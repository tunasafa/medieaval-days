#!/usr/bin/env python3
"""Bake a flat-color Forma GLB into a pixel-stack atlas and a Canvas sprite.

Run with Python 3 and Pillow. The generated images have no runtime dependencies.
"""

import argparse
import json
import math
import struct
from collections import defaultdict
from pathlib import Path

from PIL import Image, ImageDraw


def read_glb(path):
    data = path.read_bytes()
    magic, version, _ = struct.unpack_from('<4sII', data)
    if (magic, version) != (b'glTF', 2):
        raise ValueError('Expected a glTF 2.0 binary model')

    size, chunk_type = struct.unpack_from('<I4s', data, 12)
    if chunk_type != b'JSON':
        raise ValueError('Missing GLB JSON chunk')
    model = json.loads(data[20:20 + size])
    binary_size, binary_type = struct.unpack_from('<I4s', data, 20 + size)
    if binary_type != b'BIN\x00':
        raise ValueError('Missing GLB binary chunk')
    binary = memoryview(data)[28 + size:28 + size + binary_size]
    return model, binary


def read_accessor(model, binary, index):
    accessor = model['accessors'][index]
    view = model['bufferViews'][accessor['bufferView']]
    component = {5121: 'B', 5123: 'H', 5125: 'I', 5126: 'f'}[accessor['componentType']]
    count = {'SCALAR': 1, 'VEC3': 3}[accessor['type']]
    layout = struct.Struct('<' + component * count)
    start = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
    stride = view.get('byteStride', layout.size)
    return [layout.unpack_from(binary, start + i * stride) for i in range(accessor['count'])]


def world_position(position, node):
    sx, sy, sz = node.get('scale', (1, 1, 1))
    x, y, z = position[0] * sx, position[1] * sy, position[2] * sz
    qx, qy, qz, qw = node.get('rotation', (0, 0, 0, 1))
    tx, ty, tz = node.get('translation', (0, 0, 0))
    # Rotate the scaled vector with the glTF node quaternion.
    ux, uy, uz = 2 * (qy * z - qz * y), 2 * (qz * x - qx * z), 2 * (qx * y - qy * x)
    return (
        x + qw * ux + qy * uz - qz * uy + tx,
        y + qw * uy + qz * ux - qx * uz + ty,
        z + qw * uz + qx * uy - qy * ux + tz,
    )


def srgb(linear):
    value = 12.92 * linear if linear <= 0.0031308 else 1.055 * linear ** (1 / 2.4) - 0.055
    return round(max(0, min(1, value)) * 255)


def read_parts(path):
    model, binary = read_glb(path)
    scene = model['scenes'][model.get('scene', 0)]
    parts = []
    for node_index in scene['nodes']:
        node = model['nodes'][node_index]
        if 'matrix' in node or 'children' in node:
            raise ValueError('Expected a flat Forma scene with individual mesh nodes')
        for primitive in model['meshes'][node['mesh']]['primitives']:
            if primitive.get('mode', 4) != 4:
                raise ValueError('Expected triangle geometry')
            positions = read_accessor(model, binary, primitive['attributes']['POSITION'])
            vertices = [world_position(position, node) for position in positions]
            indices = [index for index, in read_accessor(model, binary, primitive['indices'])]
            material = model['materials'][primitive['material']]['pbrMetallicRoughness']
            color = tuple(srgb(channel) for channel in material['baseColorFactor'][:3])
            triangles = [
                tuple(vertices[index] for index in indices[i:i + 3])
                for i in range(0, len(indices), 3)
            ]
            span = (max(axis) - min(axis) for axis in zip(*vertices))
            parts.append((math.prod(span), color, triangles))
    # Overlaid detail pieces take precedence over the bulk of a wall or tower.
    return sorted(parts, key=lambda part: part[0], reverse=True)


def sample_cells(lower, upper, sample_offset):
    return range(math.ceil(lower - sample_offset), math.floor(upper - sample_offset) + 1)


def voxelize(parts, voxel_size):
    voxels = {}
    # Sample through the horizontal origin and center each layer above ground.
    # A tiny shift avoids hitting a vertex or seam exactly.
    offset_x, offset_y, offset_z = 0.00001, 0.50002, 0.00003
    for _, color, triangles in parts:
        intersections = defaultdict(list)
        for triangle in triangles:
            a, b, c = [tuple(coord / voxel_size for coord in vertex) for vertex in triangle]
            ax, ay, az = a
            bx, by, bz = b
            cx, cy, cz = c
            determinant = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz)
            if abs(determinant) < 1e-10:
                continue
            for x in sample_cells(min(ax, bx, cx), max(ax, bx, cx), offset_x):
                dx = x + offset_x - cx
                for z in sample_cells(min(az, bz, cz), max(az, bz, cz), offset_z):
                    dz = z + offset_z - cz
                    u = ((bz - cz) * dx + (cx - bx) * dz) / determinant
                    v = ((cz - az) * dx + (ax - cx) * dz) / determinant
                    if u >= 0 and v >= 0 and u + v <= 1:
                        intersections[x, z].append(u * ay + v * by + (1 - u - v) * cy)

        for (x, z), heights in intersections.items():
            crossings = []
            for height in sorted(heights):
                if not crossings or height - crossings[-1] > 1e-7:
                    crossings.append(height)
            if len(crossings) % 2:
                raise ValueError('Open surface in Forma mesh. Use strict GLB export.')
            for lower, upper in zip(crossings[::2], crossings[1::2]):
                for y in sample_cells(lower, upper, offset_y):
                    voxels[x, y, z] = color
    if not voxels:
        raise ValueError('The selected voxel size produced an empty stack')
    return voxels


def make_atlas(voxels):
    mins = [min(axis) for axis in zip(*voxels)]
    maxs = [max(axis) for axis in zip(*voxels)]
    width, slices, depth = [upper - lower + 1 for lower, upper in zip(mins, maxs)]
    columns = min(slices, 8)
    atlas = Image.new('RGBA', (width * columns, depth * math.ceil(slices / columns)))
    for (x, y, z), color in voxels.items():
        layer = y - mins[1]
        atlas_x = layer % columns * width + x - mins[0]
        atlas_y = layer // columns * depth + z - mins[2]
        atlas.putpixel((atlas_x, atlas_y), (*color, 255))
    metadata = {'sliceWidth': width, 'sliceDepth': depth, 'columns': columns, 'sliceCount': slices, 'origin': mins}
    return atlas, metadata


def render_sprite(voxels, elevation, yaw, width, frame=None):
    pitch, yaw = math.radians(elevation), math.radians(yaw)
    cos_p, sin_p = math.cos(pitch), math.sin(pitch)
    cos_y, sin_y = math.cos(yaw), math.sin(yaw)

    def project(x, y, z):
        return cos_y * x - sin_y * z, sin_p * (sin_y * x + cos_y * z) - cos_p * y

    def distance(cell):
        x, y, z = cell
        return cos_p * (sin_y * x + cos_y * z) + sin_p * y

    faces = [((0, 1, 0), ((0, 1, 0), (1, 1, 0), (1, 1, 1), (0, 1, 1)), 1.18)]
    if abs(sin_y) > 1e-8:
        edge = int(sin_y > 0)
        faces.insert(0, ((2 * edge - 1, 0, 0), ((edge, 0, 0), (edge, 0, 1), (edge, 1, 1), (edge, 1, 0)), 0.76))
    if abs(cos_y) > 1e-8:
        edge = int(cos_y > 0)
        faces.insert(-1, ((0, 0, 2 * edge - 1), ((0, 0, edge), (1, 0, edge), (1, 1, edge), (0, 1, edge)), 0.92))
    visible_faces = []
    for x, y, z in sorted(voxels, key=distance):
        color = voxels[x, y, z]
        for (dx, dy, dz), corners, shade in faces:
            if (x + dx, y + dy, z + dz) not in voxels:
                points = [project(x + i - 0.5, y + j, z + k - 0.5) for i, j, k in corners]
                shaded = tuple(min(255, round(channel * shade)) for channel in color)
                visible_faces.append((points, shaded))

    if frame is None:
        points = [point for face, _ in visible_faces for point in face]
        min_x, min_y = (min(axis) for axis in zip(*points))
        max_x, max_y = (max(axis) for axis in zip(*points))
        scale = (width - 3) / (max_x - min_x)
        height = math.ceil((max_y - min_y) * scale) + 3
        origin_x, origin_y = 1 - min_x * scale, 1 - min_y * scale
        pivot = [round(-min_x * scale) + 1, round(-min_y * scale) + 1]
    else:
        height, scale, origin_x, origin_y = frame
        pivot = [round(origin_x), round(origin_y)]

    image = Image.new('RGBA', (width, height))
    draw = ImageDraw.Draw(image)
    for face, color in visible_faces:
        pixels = [(round(x * scale + origin_x), round(y * scale + origin_y)) for x, y in face]
        draw.polygon(pixels, fill=(*color, 255))
    return image, pivot


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('model', type=Path)
    parser.add_argument('--voxel-size', type=float, default=0.08, help='Voxel edge length in meters')
    parser.add_argument('--elevation', type=float, default=60, help='Camera elevation above the ground in degrees')
    parser.add_argument('--yaw', type=float, default=25, help='Horizontal camera rotation in degrees')
    parser.add_argument('--width', type=int, default=64, help='Baked sprite width in pixels')
    args = parser.parse_args()
    if not math.isfinite(args.voxel_size) or args.voxel_size <= 0:
        parser.error('Voxel size must be a positive finite number')
    if not (0 < args.elevation < 90 and 0 < args.yaw < 90 and args.width >= 8):
        parser.error('Use camera angles between 0 and 90 degrees and a width of at least 8')

    voxels = voxelize(read_parts(args.model), args.voxel_size)
    atlas, metadata = make_atlas(voxels)
    sprite, pivot = render_sprite(voxels, args.elevation, args.yaw, args.width)
    atlas.save(args.model.with_suffix('.stack.png'), optimize=True)
    sprite.save(args.model.with_suffix('.sprite.png'), optimize=True)
    metadata.update(voxelSize=args.voxel_size, elevation=args.elevation, yaw=args.yaw, spritePivot=pivot)
    args.model.with_suffix('.stack.json').write_text(json.dumps(metadata, indent=2) + '\n')
    print(f'{metadata["sliceCount"]} slices, {len(voxels)} voxels baked into a {sprite.width}×{sprite.height} sprite')


if __name__ == '__main__':
    main()
