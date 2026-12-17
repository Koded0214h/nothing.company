"""Models the extractor: blender -b --factory-startup -P tools/blender/machine.py [-- preview.png]

Three nested rings on gimbals, two claws of stone holding them, and a broken halo behind.
Origin is the centre of the cube. Faces +Z (towards the visitor). Metres, Y-up.
"""
import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from film import *
from mathutils import Matrix, Vector

clear()
random.seed(7)
TAU = math.tau


def outer():
    """The ring you turn: stepped, with raised segments, bolts and engraved marks."""
    out = [mesh_of(fix(lathe([(1.33, -0.1), (1.40, -0.1), (1.40, -0.085), (1.50, -0.085), (1.50, -0.1), (1.56, -0.1), (1.58, -0.06), (1.58, -0.028), (1.555, -0.02), (1.555, 0.02), (1.58, 0.028), (1.58, 0.06), (1.56, 0.1), (1.50, 0.1), (1.50, 0.085), (1.40, 0.085), (1.40, 0.1), (1.33, 0.1), (1.315, 0.06), (1.315, -0.06)], 160)), 0.005, 2, 20)]
    dark = []
    for i in range(24):
        a = TAU * i / 24
        long = i % 2 == 0
        out.append(mesh_of(fix(box(0.21 if long else 0.1, 0.066, 0.215, (0, 1.45, 0), a)), 0.007))
        if long:
            for s in (-1, 1):
                dark.append(mesh_of(rod(0.011, 0.235, (s * 0.07, 1.45, 0), spin=a, n=6), 0.002, 1))
            # Teeth reaching in, each a split blade.
            for s in (-1, 1):
                dark.append(mesh_of(fix(box(0.028, 0.19, 0.06, (s * 0.034, 1.235, 0), a)), 0.005))
            dark.append(mesh_of(fix(box(0.12, 0.05, 0.11, (0, 1.315, 0), a)), 0.008))
            dark.append(mesh_of(rod(0.014, 0.1, (0, 1.16, 0), "x", a, 12), 0.003, 1))
    for i in range(144):
        a = TAU * i / 144
        if i % 6:
            for z in (-0.1, 0.1):
                dark.append(mesh_of(fix(box(0.004, 0.03 if i % 3 else 0.045, 0.004, (0, 1.53, z), a))))
    return both(out), both(dark)


def middle():
    """Bronze, turning the other way. Cut into arcs of different weight."""
    out = [mesh_of(fix(lathe([(1.035, -0.022), (1.075, -0.022), (1.075, 0.022), (1.035, 0.022)], 140)), 0.005, 2, 20)]
    for i in range(36):
        a = TAU * i / 36
        if i % 9 in (0, 1, 2, 4):
            out.append(mesh_of(fix(box(0.15, 0.05, 0.1, (0, 1.055, 0), a)), 0.008))
        elif i % 9 == 6:
            out.append(mesh_of(rod(0.036, 0.16, (0, 1.055, 0), spin=a), 0.006))
            out.append(mesh_of(rod(0.02, 0.2, (0, 1.055, 0), spin=a, n=16), 0.004))
    return both(out)


def inner():
    """A thin ring at an angle, carrying three emitters aimed at the cube."""
    out = [mesh_of(fix(lathe([(0.925, -0.03), (0.945, -0.034), (0.96, 0), (0.945, 0.034), (0.925, 0.03)], 130)), 0.003, 1, 20)]
    for i in range(3):
        a = TAU * i / 3
        out.append(mesh_of(fix(box(0.17, 0.07, 0.13, (0, 0.94, 0), a)), 0.012))
        # The cube's corners reach 0.866, so nothing here may come closer than that.
        out.append(mesh_of(rod(0.034, 0.05, (0, 0.9, 0), "y", a), 0.006))
    return both(out)


def rough(o, size, seed, cuts=4):
    """Breaks a clean block: subdivide, push along noise, keep big flat faces."""
    m = o.modifiers.new("s", "SUBSURF"); m.subdivision_type = "SIMPLE"; m.levels = m.render_levels = cuts
    for scale, strength in ((0.5, size), (0.12, size * 0.35)):
        t = bpy.data.textures.new("n", "VORONOI" if scale > 0.3 else "CLOUDS"); t.noise_scale = scale
        e = bpy.data.objects.new("seed", None); e.location = (seed * 3.1, seed * 1.7, seed); bpy.context.collection.objects.link(e)
        m = o.modifiers.new("d", "DISPLACE"); m.texture = t; m.strength = strength; m.mid_level = 0.5; m.texture_coords = "OBJECT"; m.texture_coords_object = e
    return o


def claws():
    """Two horns of dark stone rising from the plinth to hold the outer ring."""
    out = []
    for s in (-1, 1):
        n = 26
        v, f = [], []
        for i in range(n):
            k = i / (n - 1)
            a = math.radians(-97 + 88 * k)
            r = 1.80 + 0.05 * math.sin(k * math.pi)
            wide = 0.30 * (1 - k) ** 0.75 + 0.015
            deep = 0.34 * (1 - k) ** 0.6 + 0.02
            for x, z in ((-1, -1), (1, -1), (1.25, 0), (1, 1), (-1, 1), (-0.75, 0)):
                rr = r + x * wide / 2
                v.append((s * rr * math.cos(a) + s * 0.0, rr * math.sin(a) + (0.0), z * deep / 2))
        for i in range(n - 1):
            for j in range(6):
                f.append((i * 6 + j, i * 6 + (j + 1) % 6, (i + 1) * 6 + (j + 1) % 6, (i + 1) * 6 + j))
        f += [tuple(range(6)), tuple(range(n * 6 - 1, n * 6 - 7, -1))]
        o = fix(new("claw", v, f))
        out.append(mesh_of(o, 0.018, 2, 25))
        # Grips, and the arms that carry them.
        for deg in (-62, -28):
            a = math.radians(deg) if s > 0 else math.radians(180 - deg)
            out.append(mesh_of(fix(box(0.2, 0.14, 0.3, (0, 1.665, 0), a - math.pi / 2)), 0.02))
    out.append(mesh_of(fix(box(1.5, 0.2, 0.7, (0, -1.72, 0))), 0.02))
    return both(out)


def halo():
    """A ring of stone behind the machine, shattered, its pieces still hanging in place."""
    pieces = []
    n = 19
    for i in range(n):
        if i in (3, 11, 12):
            continue
        a0, a1 = TAU * (i + random.uniform(0.02, 0.13)) / n, TAU * (i + random.uniform(0.87, 0.98)) / n
        r0, r1 = 2.42 + random.uniform(-0.04, 0.04), 2.92 + random.uniform(-0.12, 0.12)
        seg = 5
        v, f = [], []
        for k in range(seg + 1):
            a = a0 + (a1 - a0) * k / seg
            for r, z in ((r0, -0.16), (r1, -0.16), (r1, 0.16), (r0, 0.16)):
                v.append((r * math.sin(a), r * math.cos(a), z))
        for k in range(seg):
            for j in range(4):
                f.append((k * 4 + j, k * 4 + (j + 1) % 4, (k + 1) * 4 + (j + 1) % 4, (k + 1) * 4 + j))
        f += [(0, 1, 2, 3), (seg * 4 + 3, seg * 4 + 2, seg * 4 + 1, seg * 4)]
        o = rough(fix(new("piece", v, f)), 0.05, i, 3)
        mid = (a0 + a1) / 2
        push = Vector((math.sin(mid), 0, math.cos(mid))) * random.uniform(0, 0.16) + Vector((0, random.uniform(-0.18, 0.18), 0))
        c = Vector((2.66 * math.sin(mid), 0, 2.66 * math.cos(mid)))
        o.matrix_world = Matrix.Translation(c + push) @ Matrix.Rotation(random.uniform(-0.12, 0.12), 4, random.choice("XYZ")) @ Matrix.Translation(-c)
        bpy.context.view_layer.update()
        pieces.append(mesh_of(o, keep=0.5))
    return both(pieces)


def stones():
    """Four loose stones, about half a metre, for everything that floats."""
    import bmesh
    out = {}
    for k in range(4):
        bm = bmesh.new()
        pts = [Vector((random.gauss(0, 1), random.gauss(0, 1), random.gauss(0, 1))).normalized() * random.uniform(0.2, 0.27) * 1.0 for _ in range(15)]
        for p in pts:
            bm.verts.new((p.x * 1.15, p.y * 0.9, p.z * random.uniform(0.6, 1)))
        r = bmesh.ops.convex_hull(bm, input=bm.verts)
        bmesh.ops.delete(bm, geom=[g for g in r["geom_interior"] if isinstance(g, bmesh.types.BMVert)], context="VERTS")
        me = bpy.data.meshes.new("stone"); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new("stone", me); bpy.context.collection.objects.link(o)
        b = o.modifiers.new("b", "BEVEL"); b.width = 0.012; b.segments = 1; b.limit_method = "NONE"
        out[f"stone{k}"] = mesh_of(rough(o, 0.03, k + 40, 2), keep=0.5)
    return out


def lantern():
    """Hangs from its handle at the origin: a cage around a small flame."""
    iron = [mesh_of(rod(0.0045, 0.11, (0, 0.0, 0), n=10), 0.001, 1)]
    for s in (-1, 1):
        iron.append(mesh_of(rod(0.0035, 0.075, (0, -0.036, s * 0.052), "y", n=8)))
    iron += [mesh_of(rod(0.062, 0.012, (0, -0.078, 0), "y", n=6), 0.003), mesh_of(rod(0.04, 0.02, (0, -0.064, 0), "y", n=6), 0.004), mesh_of(rod(0.066, 0.016, (0, -0.245, 0), "y", n=6), 0.004)]
    for i in range(6):
        a = TAU * i / 6
        iron.append(mesh_of(rod(0.0038, 0.16, (0.054 * math.cos(a), -0.162, 0.054 * math.sin(a)), "y", n=6)))
    return both(iron)


ring, teeth = outer()
parts = {"ring": ring, "teeth": teeth, "middle": middle(), "inner": inner(), "claws": claws(), "halo": halo(), "lantern": lantern(), **stones()}
write("machine.bin", parts)

if "--" in sys.argv:
    steel, dark, bronze, stone = paint("steel", (0.6, 0.58, 0.55), 0.28, 1), paint("dark", (0.07, 0.07, 0.075), 0.4, 1), paint("bronze", (0.55, 0.33, 0.16), 0.3, 1), paint("stone", (0.16, 0.15, 0.14), 0.9)
    look = {"ring": (steel, 0), "teeth": (dark, 0), "middle": (bronze, 24), "inner": (bronze, -38), "claws": (stone, 0), "halo": (stone, 0)}
    for k, (m, tilt) in look.items():
        o = add(k, parts[k][0], parts[k][3], m, (0, 0, -1.6 if k == "halo" else 0))
        o.data.normals_split_custom_set_from_vertices(to_blender(parts[k][1]).tolist())
        o.rotation_euler = (math.radians(tilt) * 0.6, 0, math.radians(tilt))
    for k in range(4):
        add(f"s{k}", parts[f"stone{k}"][0], parts[f"stone{k}"][3], stone, (-2.9 + k * 0.62, -1.5, 1.3))
    add("lan", parts["lantern"][0] * 4, parts["lantern"][3], dark, (2.6, -0.5, 1.2))
    add("ground", np.array([[-9, -1.82, -9], [9, -1.82, -9], [9, -1.82, 9], [-9, -1.82, 9]]), [[0, 2, 1], [0, 3, 2]], paint("g", (0.2, 0.19, 0.18), 0.5))
    preview(sys.argv[-1], (1.6, 0.5, 8.6), (0, 0.25, 0), lens=46, sun=(0.5, 0.6, 0.7))
