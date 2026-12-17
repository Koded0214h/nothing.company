"""Removes detail nobody can see: blender -b --factory-startup -P tools/blender/lighten.py [-- preview.png]

Run last, after the other model tools. Each part is brought down to a number of triangles, and takes its
shading from the full model so it still looks like it. Parts already small enough are left alone.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from film import *
from mathutils.bvhtree import BVHTree
from mathutils.interpolate import poly_3d_calc

MOST = {
    "colossi.bin": {"mind": 15000, "heart": 15000, "middle": 15000},
    "relics.bin": {"heart": 34000},
    "machine.bin": {"halo": 15000, "stone0": 640, "stone1": 640, "stone2": 640, "stone3": 600},
    "artifacts.bin": {
        "brain": 38000, "eye_white": 7000, "eye_iris": 12000, "eye_veins": 16000, "bell": 5000, "gramophone": 6500, "cup": 4500,
        "hourglass": 5000, "umbrella": 5000, "crown": 5000, "bulb": 3000, "clock": 4500, "phone": 6000,
    },
}


def lighten(part, most):
    pos, nor, ao, tri = part
    tri = tri.astype(int)
    if len(tri) <= most * 1.05:
        return part
    # Corners were split where the shading breaks. Join them up again so nothing tears.
    _, first, back = np.unique(np.round(pos * 20000).astype(int), axis=0, return_index=True, return_inverse=True)
    back = back.reshape(-1)
    joined = back[tri]
    joined = joined[(joined[:, 0] != joined[:, 1]) & (joined[:, 1] != joined[:, 2]) & (joined[:, 0] != joined[:, 2])]
    clear()
    o = add("part", pos[first], joined)
    m = o.modifiers.new("d", "DECIMATE")
    m.ratio = most / len(joined)
    m.use_collapse_triangulate = True
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    p = to_site(np.array([v.co for v in e.vertices]))
    t = np.array([f.vertices for f in e.polygons])
    t = t[np.linalg.norm(np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]), axis=1) > 1e-10]
    tree = BVHTree.FromPolygons(pos.tolist(), tri.tolist())
    middle = p[t].mean(1)
    flat = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    flat /= np.linalg.norm(flat, axis=1)[:, None]
    P, N, A = [], [], []
    for f in range(len(t)):
        for c in t[f]:
            # A little inside the triangle, so a corner on a hard edge knows which side it belongs to.
            at = Vector(p[c] * 0.92 + middle[f] * 0.08)
            hit, _, i, _ = tree.find_nearest(at)
            w = np.array(poly_3d_calc([Vector(pos[k]) for k in tri[i]], hit))
            n = w @ nor[tri[i]]
            if n @ flat[f] < 0:
                n = flat[f]
            P.append(p[c]); N.append(n / max(1e-9, np.linalg.norm(n))); A.append(w @ ao[tri[i]])
    P, N, A = np.array(P), np.array(N), np.array(A)
    # Corners that nearly agree become one point again.
    bend = np.empty(len(P), int)
    seen = {}
    out = []
    for i, key in enumerate(map(tuple, np.round(P * 20000).astype(int))):
        for j in seen.setdefault(key, []):
            if out[j][1] @ N[i] / np.linalg.norm(out[j][1]) > 0.9:
                out[j][1] += N[i]; out[j][2] += A[i]; out[j][3] += 1
                bend[i] = j
                break
        else:
            seen[key].append(len(out))
            bend[i] = len(out)
            out.append([P[i], N[i].copy(), A[i], 1])
    n = np.array([x[1] for x in out])
    return np.array([x[0] for x in out]), n / np.linalg.norm(n, axis=1)[:, None], np.array([x[2] / x[3] for x in out]), bend.reshape(-1, 3)


shown = {}
for name, most in MOST.items():
    parts = read(name)
    for k, n in most.items():
        before = len(parts[k][3])
        parts[k] = lighten(parts[k], n)
        shown[name + k] = (before, parts[k])
        print("LIGHTER", k, before, "->", len(parts[k][3]), "points", len(parts[k][0]), flush=True)
    write(name, parts)

if "--" in sys.argv:
    clear()
    plain = paint("plain", (0.5, 0.48, 0.45), 0.4)
    for i, (k, (_, v)) in enumerate(shown.items()):
        p = v[0] - (v[0].min(0) + v[0].max(0)) / 2
        o = add(k, p / np.ptp(p, axis=0).max(), v[3], plain, ((i % 7 - 3) * 1.22, 2.4 - (i // 7) * 1.2, 0))
        o.data.normals_split_custom_set_from_vertices(to_blender(v[1]).tolist())
    preview(sys.argv[-1], (0, 1.2, 12), (0, 1.2, 0), size=(1800, 800), lens=46, sun=(-0.6, 0.8, 0.8))
