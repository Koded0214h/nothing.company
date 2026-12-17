"""Shared by the Blender scripts: the .bin mesh format the site loads, and a quick preview render.

The site is Y-up and Blender is Z-up. Everything here converts on the way in and out.
"""
import gzip
import json
import math
import struct
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

PUBLIC = Path(__file__).resolve().parents[2] / "public" / "film"


def pad(b):
    return b + b"\0" * (-len(b) % 4)


def read(name):
    raw = (Path(name) if Path(name).is_absolute() else PUBLIC / name).read_bytes()
    raw = gzip.decompress(raw) if raw[:2] == b"\x1f\x8b" else raw
    n = struct.unpack_from("<I", raw)[0]
    at = 4 + len(pad(raw[4 : 4 + n]))
    out = {}
    for part, points, count in json.loads(raw[4 : 4 + n]):
        pos = np.frombuffer(raw, "<i2", points * 3, at).reshape(-1, 3) / 10000
        at += (points * 6 + 3) // 4 * 4
        nor = np.frombuffer(raw, "i1", points * 4, at).reshape(-1, 4) / 127
        at += points * 4
        index = np.frombuffer(raw, "<u2", count, at).reshape(-1, 3)
        at += (count * 2 + 3) // 4 * 4
        out[part] = (pos, nor[:, :3], nor[:, 3], index)
    return out


def write(name, parts):
    """parts: {name: (positions, normals, occlusion, triangles)}, Y-up metres."""
    head = json.dumps([[k, len(p[0]), int(p[3].size)] for k, p in parts.items()], separators=(",", ":")).encode()
    chunks = [struct.pack("<I", len(head)), pad(head)]
    for k, (pos, nor, ao, index) in parts.items():
        assert len(pos) < 65536, f"{k} has too many points: {len(pos)}"
        assert np.abs(pos).max() < 3.27, f"{k} is too large for 0.1 mm steps"
        chunks += [
            pad(np.round(pos * 10000).astype("<i2").tobytes()),
            np.round(np.column_stack([nor, ao]).clip(-1, 1) * 127).astype("i1").tobytes(),
            pad(index.astype("<u2").tobytes()),
        ]
    # Zipped here because the host does not compress .bin files. The page unzips them.
    out = gzip.compress(b"".join(chunks), 9, mtime=0)
    (PUBLIC / name).write_bytes(out)
    print("WROTE", name, round(len(out) / 1e6, 2), "MB", {k: len(p[3]) for k, p in parts.items()})


def to_blender(p):
    return np.column_stack([p[:, 0], -p[:, 2], p[:, 1]])


def to_site(p):
    return np.column_stack([p[:, 0], p[:, 2], -p[:, 1]])


TAU = math.tau


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def add(name, pos, index, material=None, at=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(to_blender(np.asarray(pos)).tolist(), [], np.asarray(index).tolist())
    mesh.shade_smooth()
    o = bpy.data.objects.new(name, mesh)
    o.location = (at[0], -at[2], at[1])
    bpy.context.collection.objects.link(o)
    if material:
        mesh.materials.append(material)
    return o


def mesh_of(o, bevel=0.0, segments=2, angle=32, keep=1.0):
    """Evaluate with bevels and weighted normals, so edges catch the light as machined edges do."""
    if bevel:
        m = o.modifiers.new("b", "BEVEL"); m.width = bevel; m.segments = segments; m.limit_method = "ANGLE"; m.angle_limit = math.radians(angle); m.harden_normals = True
    m = o.modifiers.new("w", "WEIGHTED_NORMAL"); m.keep_sharp = True
    if keep < 1:
        m = o.modifiers.new("d", "DECIMATE"); m.ratio = keep
    o.modifiers.new("t", "TRIANGULATE").keep_custom_normals = True
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    # Split per corner, then weld corners that agree.
    n = len(e.loops)
    pos = np.array([e.vertices[l.vertex_index].co for l in e.loops]).reshape(n, 3)
    nor = np.array([c.vector for c in e.corner_normals]).reshape(n, 3)
    mat = np.array(o.matrix_world)
    pos = pos @ mat[:3, :3].T + mat[:3, 3]
    nor = nor @ mat[:3, :3].T
    keyed = np.round(np.column_stack([pos * 20000, nor * 60])).astype(int)
    _, first, inverse = np.unique(keyed, axis=0, return_index=True, return_inverse=True)
    tri = inverse.reshape(-1)[np.array([l.index for l in e.loops])].reshape(-1, 3)
    bpy.data.objects.remove(o)
    return to_site(pos[first]), to_site(nor[first]), np.ones(len(first)), tri


def new(name, verts, faces, smooth=False):
    """Vertices given Y-up."""
    me = bpy.data.meshes.new(name)
    me.from_pydata(to_blender(np.array(verts, float)).tolist(), [], faces)
    if smooth:
        me.shade_smooth()
    me.validate(); me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o


def lathe(profile, n=180, gaps=()):
    """A closed profile (radius, z) swept around Z."""
    v = [(r * math.cos(a), r * math.sin(a), z) for a in (TAU * i / n for i in range(n)) for r, z in profile]
    k = len(profile)
    f = [(i * k + j, i * k + (j + 1) % k, ((i + 1) % n) * k + (j + 1) % k, ((i + 1) % n) * k + j) for i in range(n) for j in range(k)]
    return new("lathe", v, f, True)


def box(w, h, d, at=(0, 0, 0), spin=0.0, taper=1.0):
    """spin turns the finished box around Z, the way parts sit around a ring."""
    v = []
    for y in (-1, 1):
        for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            s = taper if y > 0 else 1
            px, py, pz = x * w / 2 * s + at[0], y * h / 2 + at[1], z * d / 2 * s + at[2]
            v.append((px * math.cos(spin) - py * math.sin(spin), px * math.sin(spin) + py * math.cos(spin), pz))
    return new("box", v, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)])


def rod(r, length, at, axis="z", spin=0.0, n=24):
    v = []
    for s in (-1, 1):
        for i in range(n):
            a = TAU * i / n
            p = {"z": (r * math.cos(a), r * math.sin(a), s * length / 2), "x": (s * length / 2, r * math.cos(a), r * math.sin(a)), "y": (r * math.cos(a), s * length / 2, r * math.sin(a))}[axis]
            x, y, z = (p[i] + at[i] for i in range(3))
            v.append((x * math.cos(spin) - y * math.sin(spin), x * math.sin(spin) + y * math.cos(spin), z))
    o = new("rod", v, [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], True)
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    return o


def both(list_):
    n = 0; out = [[], [], [], []]
    for p, q, a, t in list_:
        for k, x in enumerate((p, q, a, t + n)):
            out[k].append(x)
        n += len(p)
    return tuple(map(np.concatenate, out))


def fix(o):
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()
    return o


def tube(points, r, n=10, closed=False, steps=0):
    """A round bar along a path. r is one number, or one per point. steps smooths the path first."""
    p = [Vector(q) for q in points]
    if steps:
        fine = []
        rng = range(len(p)) if closed else range(len(p) - 1)
        get = (lambda i: p[i % len(p)]) if closed else (lambda i: p[max(0, min(len(p) - 1, i))])
        for i in rng:
            a, b, c, d = get(i - 1), get(i), get(i + 1), get(i + 2)
            for s in range(steps):
                t = s / steps
                fine.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        if not closed:
            fine.append(p[-1])
        p = fine
    k = len(p)
    rs = list(r) if hasattr(r, "__len__") else [r] * k
    if len(rs) != k:
        rs = np.interp(np.linspace(0, 1, k), np.linspace(0, 1, len(rs)), rs).tolist()
    v, side = [], None
    for i in range(k):
        along = ((p[(i + 1) % k] - p[i - 1]) if closed else (p[min(k - 1, i + 1)] - p[max(0, i - 1)])).normalized()
        if side is None:
            side = along.cross(Vector((0, 0, 1)) if abs(along.z) < 0.9 else Vector((1, 0, 0)))
        side = (side - along * side.dot(along)).normalized()
        up = along.cross(side)
        v += [tuple(p[i] + (side * math.cos(TAU * j / n) + up * math.sin(TAU * j / n)) * rs[i]) for j in range(n)]
    f = [(i * n + j, i * n + (j + 1) % n, ((i + 1) % k) * n + (j + 1) % n, ((i + 1) % k) * n + j) for i in range(k if closed else k - 1) for j in range(n)]
    if not closed:
        f += [tuple(range(n)), tuple(range(k * n - 1, (k - 1) * n - 1, -1))]
    return fix(new("tube", v, f, True))


def turned(profile, n=40, steps=0):
    """(radius, height) spun around Y, like on a lathe. Radius 0 closes an end."""
    if steps:
        pts = [Vector((r, y, 0)) for r, y in profile]
        profile = []
        for i in range(len(pts) - 1):
            a, b, c, d = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]
            for s in range(steps):
                t = s / steps
                q = 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
                profile.append((max(0.0, q.x), q.y))
        profile.append((pts[-1].x, pts[-1].y))
    v, rings = [], []
    for r, y in profile:
        if r < 1e-5:
            rings.append([len(v)] * n); v.append((0, y, 0))
        else:
            rings.append(list(range(len(v), len(v) + n)))
            v += [(r * math.cos(TAU * i / n), y, r * math.sin(TAU * i / n)) for i in range(n)]
    f = []
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            q = list(dict.fromkeys((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i])))
            if len(q) > 2:
                f.append(q)
    for ring, flip in ((rings[0], 1), (rings[-1], -1)):
        if len(set(ring)) > 1:
            f.append(ring[::flip])
    return fix(new("turned", v, f, True))


def move(part, at=(0, 0, 0), turn=(0, 0, 0), size=1.0):
    """Places a finished part. turn is degrees around X, then Y, then Z."""
    r = np.array((Matrix.Rotation(math.radians(turn[2]), 3, "Z") @ Matrix.Rotation(math.radians(turn[1]), 3, "Y") @ Matrix.Rotation(math.radians(turn[0]), 3, "X")))
    return part[0] * size @ r.T + np.array(at), part[1] @ r.T, part[2], part[3]


def shade(part, reach, rays=26):
    """Fills in how enclosed each point is."""
    from mathutils.bvhtree import BVHTree

    pos, nor, _, tri = part
    tree = BVHTree.FromPolygons(pos.tolist(), tri.tolist())
    rng = np.random.default_rng(3)
    d = rng.normal(size=(rays, 3)); d /= np.linalg.norm(d, axis=1)[:, None]
    ao = np.empty(len(pos))
    for i in range(len(pos)):
        n = nor[i]; c = d @ n
        go = d * np.sign(c)[:, None]; c = np.abs(c)
        at = Vector(pos[i] + n * reach * 0.02)
        hit = 0.0
        for k in range(rays):
            far = tree.ray_cast(at, Vector(go[k]), reach)[3]
            if far is not None:
                hit += c[k] * (1 - far / reach)
        ao[i] = 1 - hit / c.sum()
    return pos, nor, ao, tri


def paint(name, color, rough=0.8, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    return m


def preview(path, eye, target, size=(1600, 900), lens=50, samples=48, sun=(0.6, 0.5, -1.0)):
    """One CPU render, lit roughly like the hall: sun from ahead, cool light from above."""
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.render.resolution_x, s.render.resolution_y = size
    s.view_settings.view_transform = "AgX"
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.5, 0.58, 0.7, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.35
    s.world = w
    flip = lambda v: Vector((v[0], -v[2], v[1]))
    light = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    light.data.energy = 4
    light.data.angle = 0.05
    light.data.color = (1, 0.8, 0.6)
    light.rotation_euler = flip(sun).to_track_quat("Z", "Y").to_euler()
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.lens = lens
    cam.location = flip(eye)
    cam.rotation_euler = (flip(target) - flip(eye)).to_track_quat("-Z", "Y").to_euler()
    for o in (light, cam):
        s.collection.objects.link(o)
    s.camera = cam
    s.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
