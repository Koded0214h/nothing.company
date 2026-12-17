"""Drapes the traveller: blender -b --factory-startup -P tools/blender/traveller.py [-- preview.png]

Cloak, mantle and hood are flat-ish cloth, simulated falling over a posed mannequin.
"""
import hashlib
import math
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from film import *
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

clear()
scene = bpy.context.scene
FRAMES = 70
scene.frame_end = FRAMES
parts = read(str(Path(__file__).parent / "mannequin.bin"))

HAND = None


def turn(p, axis, deg):
    return np.asarray(p) @ np.array(Matrix.Rotation(math.radians(deg), 3, axis)).T


def arm(side):
    """Left hangs. Right is lifted forward and out, holding the lantern."""
    global HAND
    joint = np.array([side * 0.185, 1.385, 0])
    up, low = parts["upperArm"], parts["foreArm"]
    poses = ((lambda p: turn(turn(p, "X", 16), "Z", 21)), (lambda p: turn(turn(p, "X", 60), "Z", 24))) if side > 0 else ((lambda p: turn(p, "Z", -7)), (lambda p: turn(turn(p, "X", 12), "Z", -3)))
    a = poses[0](up[0]) + joint
    elbow = poses[0](np.array([[0, -0.28, 0]]))[0] + joint
    b = poses[1](low[0]) + elbow
    if side > 0:
        HAND = poses[1](np.array([[0.005, -0.325, 0]]))[0] + elbow
    return [(a, up[3]), (b, low[3])]


def join(list_):
    pos, tri, n = [], [], 0
    for p, t in list_:
        pos.append(p)
        tri.append(np.asarray(t, int) + n)
        n += len(p)
    return np.concatenate(pos), np.concatenate(tri)


legs = [(parts[k][0] + [s * 0.095, y, 0], parts[k][3]) for s in (-1, 1) for k, y in (("thigh", 0.92), ("shin", 0.48))]
body = join([(parts["body"][0], parts["body"][3]), *arm(-1), *arm(1)])
solid = add("solid", *join([body, *legs]))


def collide(o, gap):
    o.modifiers.new("c", "COLLISION")
    o.collision.thickness_outer = gap
    o.collision.cloth_friction = 12


collide(solid, 0.008)


def drape(name, grid, pin, stiff=8.0, mass=0.35, frames=FRAMES):
    """grid: rows x columns of points. pin(row, col) gives how firmly each is held."""
    rows, cols = grid.shape[:2]
    tri = []
    for r in range(rows - 1):
        for c in range(cols - 1):
            a = r * cols + c
            tri.append((a, a + 1, a + cols + 1, a + cols))
    # Simulating takes minutes. Set FILM_CACHE to a folder to reuse pieces that have not changed.
    key = hashlib.md5(grid.tobytes() + repr((stiff, mass, frames, HAND.tolist())).encode()).hexdigest()[:12]
    kept = Path(os.environ["FILM_CACHE"]) / f"{name}-{key}.npy" if "FILM_CACHE" in os.environ else None
    co = np.load(kept) if kept and kept.exists() else fall(name, grid, tri, pin, stiff, mass, frames)
    if kept:
        np.save(kept, co)
    print("DRAPED", name, flush=True)
    still = bpy.data.meshes.new(name)
    still.from_pydata(co.reshape(-1, 3).tolist(), [], tri)
    still.shade_smooth()
    o = bpy.data.objects.new(name, still)
    bpy.context.collection.objects.link(o)
    return o


def fall(name, grid, tri, pin, stiff, mass, frames):
    rows, cols = grid.shape[:2]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(to_blender(grid.reshape(-1, 3)).tolist(), [], tri)
    mesh.shade_smooth()
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    g = o.vertex_groups.new(name="pin")
    for r in range(rows):
        for c in range(cols):
            w = pin(r / (rows - 1), c / (cols - 1))
            if w > 0:
                g.add([r * cols + c], w, "REPLACE")
    m = o.modifiers.new("cloth", "CLOTH")
    s = m.settings
    s.quality = 9
    s.mass = mass
    s.tension_stiffness = s.compression_stiffness = 22
    s.shear_stiffness = 9
    s.bending_stiffness = stiff
    s.air_damping = 1.6
    s.vertex_group_mass = "pin"
    k = m.collision_settings
    k.collision_quality = 4
    k.distance_min = 0.006
    k.use_self_collision = True
    k.self_distance_min = 0.006
    m.point_cache.frame_end = FRAMES
    for f in range(1, frames + 1):
        scene.frame_set(f)
    got = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    co = np.empty(len(got.vertices) * 3)
    got.vertices.foreach_get("co", co)
    bpy.data.objects.remove(o)
    return co


def sweep(profile, rows, cols, start, end, oval=0.82, ripple=0.0, waves=17):
    """Cloth around the body from angle to angle. -90 degrees is straight ahead."""
    p = np.array(profile, float)
    d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
    t = np.linspace(0, d[-1], rows)
    r, y = np.interp(t, d, p[:, 0]), np.interp(t, d, p[:, 1])
    a = np.radians(np.linspace(start, end, cols))
    out = np.empty((rows, cols, 3))
    for i in range(rows):
        k = i / (rows - 1)
        w = r[i] * (1 + ripple * k * np.sin(a * waves + np.sin(a * 5) * 1.3))
        out[i] = np.column_stack([w * np.cos(a), np.full(cols, y[i]), w * np.sin(a) * (oval + (1 - oval) * min(1, k * 2))])
    return out


held = lambda depth: (lambda r, c: 1.0 if r <= depth else 0.0)
# The opening sits ahead and to the right, where the lantern arm comes through.
cloak = drape("cloak", sweep([(0.085, 1.525), (0.15, 1.505), (0.245, 1.46), (0.365, 1.27), (0.41, 1.0), (0.48, 0.2)], 84, 190, -34, 262, ripple=0.06), held(0.03))
collide(cloak, 0.006)
mantle = drape("mantle", sweep([(0.083, 1.55), (0.15, 1.535), (0.265, 1.485), (0.4, 1.3), (0.42, 1.1)], 36, 120, -72, 252, ripple=0.03, waves=9), held(0.06), stiff=3, mass=0.9, frames=60)
collide(mantle, 0.005)

# Hood: arches from one side of the neck to the other, fanned from over the brow back to the nape.
rows, cols = 46, 76
hood = np.empty((rows, cols, 3))
for i in range(rows):
    k = i / (rows - 1)
    lean = math.radians(-27 + 157 * k)
    high = np.interp(k, [0, 0.2, 0.42, 0.6, 0.8, 1], [0.345, 0.352, 0.34, 0.275, 0.17, 0.085])
    wide = np.interp(k, [0, 0.3, 0.7, 1], [0.132, 0.16, 0.145, 0.08])
    for j in range(cols):
        a = math.pi * j / (cols - 1)
        up = high * math.sin(a) ** 0.8
        x = wide * math.copysign(abs(math.cos(a)) ** 0.8, math.cos(a)) * (0.72 + 0.36 * math.sin(a))
        hood[i, j] = (x, 1.525 + up * math.cos(lean), 0.008 + up * math.sin(lean))
hood = drape("hood", hood, lambda r, c: 1.0 if min(c, 1 - c) < 0.02 or r > 0.97 else (0.5 if r < 0.02 else 0), stiff=60, mass=0.2, frames=16)


def finish(o, levels=1, thick=0.007, smooth=2):
    m = o.modifiers.new("s", "SMOOTH"); m.factor = 0.5; m.iterations = smooth
    m = o.modifiers.new("t", "SOLIDIFY"); m.thickness = thick; m.offset = 0
    if levels:
        m = o.modifiers.new("u", "SUBSURF"); m.levels = m.render_levels = levels


def final(objects, keep, occlude=0.09):
    """Evaluated, decimated, with how enclosed each point is."""
    out = []
    for o in objects:
        if keep < 1:
            m = o.modifiers.new("d", "DECIMATE"); m.ratio = keep
        m = o.modifiers.new("tri", "TRIANGULATE")
    deps = bpy.context.evaluated_depsgraph_get()
    everything = [x for x in scene.objects if x.type == "MESH" and x.name != "ground"]
    verts, faces, n = [], [], 0
    for o in everything:
        e = o.evaluated_get(deps).to_mesh()
        verts += [o.matrix_world @ v.co for v in e.vertices]
        faces += [[i + n for i in f.vertices] for f in e.polygons]
        n = len(verts)
    tree = BVHTree.FromPolygons(verts, faces)
    rng = np.random.default_rng(1)
    rays = rng.normal(size=(40, 3)); rays /= np.linalg.norm(rays, axis=1)[:, None]
    for o in objects:
        e = o.evaluated_get(deps).to_mesh()
        pos = np.array([v.co for v in e.vertices]); nor = np.array([v.normal for v in e.vertices])
        tri = np.array([f.vertices[:] for f in e.polygons])
        ao = np.empty(len(pos))
        for i, (p, nn) in enumerate(zip(pos, nor)):
            at, v = Vector(p + nn * 0.004), Vector(nn)
            hit = tot = 0.0
            for d in rays:
                d = Vector(d)
                c = d.dot(v)
                if c < 0: d, c = -d, -c
                tot += c
                far = tree.ray_cast(at, d, occlude * 2.5)[3]
                if far is not None: hit += c * (1 - far / (occlude * 2.5))
            ao[i] = 1 - hit / tot
        out.append((to_site(pos), to_site(nor), ao, tri))
    return out


def merge(list_):
    n = 0; p = []; q = []; a = []; t = []
    for x in list_:
        p.append(x[0]); q.append(x[1]); a.append(x[2]); t.append(x[3] + n); n += len(x[0])
    return tuple(map(np.concatenate, (p, q, a, t)))


for o in (cloak, mantle): finish(o, levels=0)
finish(hood, levels=0, thick=0.012, smooth=26)  # small creases read as hair from behind
if "--" in sys.argv:
    wool, skin = paint("wool", (0.09, 0.075, 0.07), 0.95), paint("skin", (0.05, 0.045, 0.045), 0.9)
    for o in (cloak, mantle, hood): o.data.materials.append(wool)
    solid.data.materials.append(skin)
c, m, h = final([cloak, mantle, hood], 0.55)
w = lambda k: (parts[k][0], parts[k][1], parts[k][2], parts[k][3].astype(int))
bn = add("bn", *body); bn.data.update()
write("traveller.bin", {
    "cloak": c, "mantle": merge([m, h]),
    "body": (body[0], to_site(np.array([v.normal for v in bn.data.vertices])), np.full(len(body[0]), 0.45), body[1]),
    "thigh": w("thigh"), "shin": w("shin"),
})
bpy.data.objects.remove(bn)
print("HAND", [round(float(x), 3) for x in HAND])
if "--" in sys.argv:
    ground = add("ground", np.array([[-9, 0, -9], [9, 0, -9], [9, 0, 9], [-9, 0, 9]]), [[0, 2, 1], [0, 3, 2]], paint("g", (0.3, 0.28, 0.26)))
    copies = [x for x in scene.objects if x.type == "MESH" and x.name != "ground"]
    for dx, rot in ((-1.15, 0), (1.15, 180)):
        for o in copies:
            k = o.copy(); k.hide_render = False
            k.matrix_world = Matrix.Translation((dx, 0, 0)) @ Matrix.Rotation(math.radians(rot), 4, "Z") @ o.matrix_world
            scene.collection.objects.link(k)
            for md in list(k.modifiers):
                if md.type == "COLLISION": k.modifiers.remove(md)
    for o in copies: o.rotation_euler.z = math.radians(90)
    preview(sys.argv[-1], (0, 1.2, 6.6), (0, 0.92, 0), lens=68, sun=(0.7, 0.8, 0.5))
