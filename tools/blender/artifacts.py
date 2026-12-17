"""Models what is kept in the vault: blender -b --factory-startup -P tools/blender/artifacts.py [-- preview.png]

Each thing is missing something, because the company took it. Metres, Y-up, centred, about one unit tall.
"""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from film import *

clear()
B = lambda *a, r=0.008, **k: mesh_of(fix(box(*a, **k)), r)
T = lambda p, r, n=10, **k: mesh_of(tube(p, r, n, **k))
L = lambda p, n=40, **k: mesh_of(turned(p, n, **k), 0.0)


def ring(r, thick, at=(0, 0, 0), flat="y", n=48, m=10):
    c, s = math.cos, math.sin
    pts = [((r * c(a), 0, r * s(a)) if flat == "y" else (r * c(a), r * s(a), 0)) for a in (TAU * i / n for i in range(n))]
    return move(T(pts, thick, m, closed=True), at)


def chair():  # missing a leg
    out = [B(0.47, 0.045, 0.45, (0, 0.46, 0), r=0.018)]
    for x, z in ((-0.19, 0.18), (0.19, 0.18), (-0.19, -0.18)):
        out.append(T([(x, 0.45, z), (x * 1.06, 0.22, z * 1.06), (x * 1.12, 0, z * 1.14)], [0.02, 0.022, 0.014], 12))
    for x in (-0.19, 0.19):
        out.append(T([(x, 0.46, -0.19), (x, 0.75, -0.22), (x * 0.96, 1.04, -0.285)], [0.02, 0.019, 0.014], 12, steps=5))
    for y, z, h in ((0.98, -0.268, 0.085), (0.83, -0.236, 0.045), (0.71, -0.215, 0.045)):
        out.append(T([(-0.19, y, z), (-0.09, y, z - 0.018), (0.09, y, z - 0.018), (0.19, y, z)], 0.012, 8, steps=4))
        out.append(move(B(0.37, h, 0.016, r=0.006), (0, y, z - 0.014), (-12, 0, 0)))
    out.append(T([(-0.205, 0.2, 0.19), (-0.205, 0.2, -0.19)], 0.011))
    out.append(T([(-0.2, 0.25, 0.195), (0.2, 0.25, 0.195)], 0.011))
    return out


def door():  # missing its wall
    out = [B(0.1, 2.12, 0.17, (s * 0.5, 1.06, 0), r=0.008) for s in (-1, 1)]
    out += [B(1.18, 0.12, 0.2, (0, 2.16, 0)), B(1.26, 0.04, 0.24, (0, 2.24, 0)), B(1.1, 0.035, 0.22, (0, 0.017, 0))]
    out += [B(0.14, 0.16, 0.19, (s * 0.5, 0.11, 0)) for s in (-1, 1)]
    leaf = [B(0.885, 2.04, 0.042, (0.4425, 1.06, 0), r=0.004)]
    for y, h in ((1.6, 0.72), (0.86, 0.48), (0.36, 0.34)):
        for x in (0.25, 0.635):
            for z in (-1, 1):
                leaf += [B(0.31, h, 0.014, (x, y, z * 0.022), r=0.006), B(0.23, h - 0.08, 0.022, (x, y, z * 0.03), r=0.009)]
    for z in (-1, 1):
        knob = L([(0, 0.075), (0.02, 0.073), (0.032, 0.055), (0.026, 0.036), (0.011, 0.026), (0.011, 0.012), (0.03, 0.008), (0.032, 0)], 24)
        leaf.append(move(knob, (0.82, 1.03, z * 0.021), (90 * z, 0, 0)))
    out += [move(p, (-0.445, 0.02, 0.06), (0, 46, 0)) for p in leaf]
    return out


def clock():  # missing its hands
    out = [mesh_of(fix(lathe([(0.4, -0.07), (0.46, -0.075), (0.5, -0.05), (0.5, 0.05), (0.47, 0.085), (0.44, 0.085), (0.425, 0.055), (0.4, 0.05)], 72)), 0.004, 2, 25)]
    out.append(mesh_of(rod(0.41, 0.09, (0, 0, 0), n=72)))
    for i in range(60):
        a = -TAU * i / 60
        if i % 5 == 0:
            out.append(mesh_of(fix(box(0.022 if i % 15 else 0.034, 0.085, 0.016, (0, 0.335, 0.05), a)), 0.003))
        else:
            out.append(mesh_of(fix(box(0.005, 0.022, 0.008, (0, 0.366, 0.047), a))))
    out.append(mesh_of(rod(0.022, 0.03, (0, 0, 0.055), n=24), 0.005))
    out += [B(0.07, 0.07, 0.07, (0, 0.53, 0)), T([(0, 0.55, 0), (0, 0.66, 0), (0, 0.7, -0.05), (0, 0.7, -0.2)], 0.022, 12, steps=5), move(L([(0.1, 0), (0.1, 0.018), (0.05, 0.03)], 32), (0, 0.7, -0.22), (90, 0, 0))]
    return out


def phone():  # nobody on the other end
    out = []
    v = []
    for y, w, d0, d1 in ((0, 0.30, 0.24, -0.2), (0.035, 0.30, 0.24, -0.2), (0.15, 0.2, 0.02, -0.15), (0.185, 0.18, -0.02, -0.14)):
        v += [(-w / 2 * 1.2, y, d0), (w / 2 * 1.2, y, d0), (w / 2 * 1.2, y, d1), (-w / 2 * 1.2, y, d1)]
    f = [(0, 1, 2, 3), (15, 14, 13, 12)] + [(i * 4 + j, i * 4 + (j + 1) % 4, i * 4 + 4 + (j + 1) % 4, i * 4 + 4 + j) for i in range(3) for j in range(4)]
    out.append(mesh_of(fix(new("body", v, f)), 0.02, 3))
    dial = [L([(0.098, 0), (0.1, 0.012), (0.09, 0.022), (0, 0.022)], 48), L([(0.034, 0.02), (0.032, 0.032), (0, 0.034)], 32)]
    for i in range(10):
        a = math.radians(60 + i * 30)
        dial.append(ring(0.0135, 0.0042, (0.068 * math.cos(a), 0.0235, -0.068 * math.sin(a)), n=18, m=8))
    out += [move(p, (0, 0.094, 0.137), (46, 0, 0)) for p in dial]
    for s in (-1, 1):
        out += [B(0.035, 0.05, 0.09, (s * 0.085, 0.205, -0.08), r=0.01), T([(s * 0.085, 0.22, -0.045), (s * 0.085, 0.26, -0.03)], [0.012, 0.009]), T([(s * 0.085, 0.22, -0.115), (s * 0.085, 0.26, -0.13)], [0.012, 0.009])]
    hand = [T([(-0.135, -0.012, 0), (-0.1, 0.032, 0), (0, 0.05, 0), (0.1, 0.032, 0), (0.135, -0.012, 0)], [0.021, 0.019, 0.0175, 0.019, 0.021], 14, steps=6)]
    cup = L([(0.024, 0.02), (0.042, 0.005), (0.045, -0.02), (0.04, -0.03), (0, -0.026)], 32)
    hand += [move(cup, (s * 0.142, -0.02, 0), (0, 0, s * 14)) for s in (-1, 1)]
    out += [move(p, (0.18, 0.47, 0.02), (12, -28, 33)) for p in hand]
    a, b = Vector((0.06, 0.4, 0.06)), Vector((-0.17, 0.04, -0.1))
    cord = []
    for i in range(330):
        t = i / 329
        c = a.lerp(b, t) + Vector((-0.1, -0.12, 0.02)) * math.sin(t * math.pi)
        cord.append(c + Vector((math.cos(t * 180), math.sin(t * 180) * 0.4, math.sin(t * 180))) * 0.013)
    out.append(T(cord, 0.0036, 5))
    return out


def key():  # missing its lock
    out = [ring(0.13, 0.021, (0, 0.36, 0), "z"), ring(0.05, 0.013, (0, 0.36, 0), "z", 28, 8)]
    for a in (30, 150, 270):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        out.append(T([(0.05 * c, 0.36 + 0.05 * s, 0), (0.125 * c, 0.36 + 0.125 * s, 0)], 0.011))
    out.append(L([(0, 0.245), (0.03, 0.24), (0.036, 0.222), (0.024, 0.2), (0.04, 0.185), (0.04, 0.17), (0.022, 0.155), (0.02, 0.1), (0.02, -0.38), (0.028, -0.39), (0.028, -0.41), (0.018, -0.42), (0.016, -0.46), (0, -0.465)], 24))
    out += [B(0.13, 0.045, 0.022, (0.08, -0.2, 0), r=0.004), B(0.13, 0.045, 0.022, (0.08, -0.34, 0), r=0.004), B(0.05, 0.16, 0.022, (0.045, -0.27, 0), r=0.004), B(0.028, 0.05, 0.022, (0.131, -0.235, 0), r=0.004), B(0.028, 0.04, 0.022, (0.131, -0.315, 0), r=0.004)]
    return out


def stairs():  # missing the floor above
    out = [L([(0.1, 0), (0.1, 0.03), (0.05, 0.05), (0.042, 0.08), (0.042, 2.3), (0.06, 2.32), (0.06, 2.36), (0.03, 2.4), (0.05, 2.45), (0.03, 2.5), (0, 2.51)], 24)]
    rail = []
    n = 17
    for i in range(n):
        a = math.radians(i * 25)
        y = 0.13 * (i + 1)
        v = []
        for h in (-0.022, 0.022):
            for r, w in ((0.03, -3), (0.72, -14.5), (0.72, 14.5), (0.03, 3)):
                b = a + math.radians(w)
                v.append((r * math.cos(b), y + h, r * math.sin(b)))
        out.append(mesh_of(fix(new("step", v, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)])), 0.006))
        p = (0.685 * math.cos(a), y, 0.685 * math.sin(a))
        out.append(T([p, (p[0], y + 0.62, p[2])], 0.0095, 8))
        rail.append((p[0], y + 0.63, p[2]))
    out.append(T(rail, 0.02, 10, steps=5))
    return out


def umbrella():  # missing the rain
    v, f = [], []
    n, rows, gores = 96, 14, 8
    for i in range(rows + 1):
        k = i / rows
        for j in range(n):
            a = TAU * j / n
            dip = abs(math.sin(a * gores / 2)) ** 0.8
            r = 0.56 * math.sin(k * 1.32) / math.sin(1.32) * (1 - 0.085 * k * k * dip)
            v.append((r * math.cos(a), 0.36 * math.cos(k * 1.32) - 0.03 * dip * k + 0.02 * (1 - dip) * k, r * math.sin(a)))
    for i in range(rows):
        for j in range(n):
            f.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
    o = new("canopy", v, f, True)
    m = o.modifiers.new("s", "SOLIDIFY"); m.thickness = 0.007; m.offset = 0
    out = [mesh_of(o)]
    for g in range(gores):
        a = TAU * g / gores
        at = lambda k, d: ((0.56 * math.sin(k * 1.32) / math.sin(1.32)) * math.cos(a), 0.36 * math.cos(k * 1.32) + 0.02 * k - d, (0.56 * math.sin(k * 1.32) / math.sin(1.32)) * math.sin(a))
        out.append(T([at(k / 8, 0.01) for k in range(9)], 0.0045, 6))
        out.append(T([at(0.52, 0.012), (0.018 * math.cos(a), 0.06, 0.018 * math.sin(a))], 0.0038, 6))
        tip = at(1, 0.004)
        out.append(T([tip, (tip[0] * 1.045, tip[1] - 0.015, tip[2] * 1.045)], [0.006, 0.003], 6))
    out += [L([(0.024, 0.04), (0.024, 0.08), (0.012, 0.085)], 16), T([(0, 0.43, 0), (0, 0.36, 0), (0, -0.5, 0)], [0.004, 0.011, 0.011], 12)]
    out.append(T([(0, -0.46, 0), (0, -0.58, 0), (0.02, -0.635, 0), (0.065, -0.655, 0), (0.11, -0.63, 0), (0.125, -0.575, 0)], [0.016, 0.0175, 0.0175, 0.0175, 0.017, 0.015], 14, steps=6))
    return out


def bell():  # missing its voice
    out = [L([(0.0, 0.42), (0.09, 0.415), (0.15, 0.38), (0.185, 0.3), (0.2, 0.18), (0.225, 0.02), (0.27, -0.13), (0.34, -0.25), (0.375, -0.31), (0.372, -0.345), (0.345, -0.35), (0.32, -0.31), (0.24, -0.15), (0.195, 0.02), (0.17, 0.18), (0.15, 0.3), (0.1, 0.37), (0, 0.385)], 72, steps=4)]
    for y, r in ((0.27, 0.196), (0.245, 0.199), (-0.06, 0.25), (-0.085, 0.258), (-0.26, 0.352)):
        out.append(ring(r, 0.007, (0, y, 0), n=64, m=8))
    out += [T([(-0.07, 0.4, 0), (-0.075, 0.49, 0), (0, 0.54, 0), (0.075, 0.49, 0), (0.07, 0.4, 0)], 0.022, 12, steps=5), T([(0, 0.4, -0.06), (0, 0.47, -0.05), (0, 0.5, 0), (0, 0.47, 0.05), (0, 0.4, 0.06)], 0.016, 12, steps=4)]
    return out


def bulb():  # missing the idea
    out = [L([(0, 0.46), (0.11, 0.445), (0.2, 0.38), (0.245, 0.27), (0.235, 0.15), (0.18, 0.03), (0.125, -0.07), (0.1, -0.16), (0.098, -0.2)], 48, steps=5)]
    thread = [(0.1, -0.19), (0.105, -0.2)]
    for i in range(6):
        y = -0.215 - i * 0.034
        thread += [(0.108, y), (0.097, y - 0.017)]
    thread += [(0.095, -0.42), (0.06, -0.455), (0.035, -0.465), (0.03, -0.485), (0, -0.49)]
    out.append(L(thread, 40))
    return out


def hourglass():  # missing the time
    out = []
    for s in (-1, 1):
        out.append(move(L([(0.25, 0), (0.262, 0.012), (0.262, 0.03), (0.24, 0.045), (0.225, 0.06), (0, 0.06)], 56), (0, s * 0.5, 0), (0 if s < 0 else 180, 0, 0)))
    half = [(0.17, 0.44), (0.185, 0.36), (0.175, 0.22), (0.11, 0.1), (0.035, 0.03), (0.02, 0.0)]
    out.append(L([(0, 0.44)] + half + [(r, -y) for r, y in half[-2::-1]] + [(0, -0.44)], 48, steps=4))
    post = [(0.018, -0.45), (0.026, -0.43), (0.014, -0.4), (0.022, -0.3), (0.016, -0.12), (0.028, -0.03), (0.032, 0), (0.028, 0.03), (0.016, 0.12), (0.022, 0.3), (0.014, 0.4), (0.026, 0.43), (0.018, 0.45)]
    for i in range(4):
        a = TAU * (i + 0.5) / 4
        out.append(move(L(post, 16, steps=2), (0.213 * math.cos(a), 0, 0.213 * math.sin(a))))
    return out


def case():  # never unpacked
    out = [mesh_of(fix(box(0.86, 0.56, 0.1, (0, 0, s * 0.056))), 0.035, 4) for s in (-1, 1)]
    for x in (-0.24, 0.24):
        for p in (B(0.055, 0.585, 0.012, (x, 0, 0.112)), B(0.055, 0.585, 0.012, (x, 0, -0.112)), B(0.055, 0.012, 0.23, (x, 0.287, 0)), B(0.055, 0.012, 0.23, (x, -0.287, 0)), B(0.085, 0.07, 0.016, (x, 0.12, 0.119))):
            out.append(p)
    for x in (-1, 1):
        for y in (-1, 1):
            for z in (-1, 1):
                out.append(mesh_of(fix(box(0.1, 0.1, 0.05, (x * 0.388, y * 0.238, z * 0.088))), 0.022, 3))
    out += [T([(-0.11, 0.285, 0), (-0.105, 0.335, 0), (-0.06, 0.358, 0), (0.06, 0.358, 0), (0.105, 0.335, 0), (0.11, 0.285, 0)], [0.012, 0.014, 0.019, 0.019, 0.014, 0.012], 12, steps=4)]
    out += [B(0.05, 0.035, 0.05, (s * 0.11, 0.288, 0)) for s in (-1, 1)]
    return out


def gramophone():  # missing the song
    out = [mesh_of(fix(box(0.5, 0.17, 0.5, (0, 0.1, 0))), 0.012), B(0.56, 0.03, 0.56, (0, 0.015, 0), r=0.01), B(0.54, 0.025, 0.54, (0, 0.195, 0), r=0.009)]
    out += [move(L([(0.2, 0), (0.205, 0.008), (0.2, 0.016), (0.075, 0.016), (0.07, 0.019), (0, 0.019)], 64), (0.02, 0.222, 0.03)), move(L([(0.008, 0), (0.008, 0.03), (0, 0.035)], 12), (0.02, 0.235, 0.03))]
    out += [move(ring(r, 0.0022, n=56, m=5), (0.02, 0.239, 0.03)) for r in (0.1, 0.13, 0.16, 0.185)]
    v, f = [], []
    n, rows = 112, 22
    for i in range(rows + 1):
        k = i / rows
        for j in range(n):
            a = TAU * j / n
            petal = 1 + 0.07 * k ** 5 * (abs(math.cos(a * 4)) ** 0.6 - 0.5)
            r = (0.022 + 0.045 * k + 0.3 * k ** 4.2) * petal
            v.append((r * math.cos(a), 0.62 * k - 0.06 * k ** 9, r * math.sin(a)))
    for i in range(rows):
        for j in range(n):
            f.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
    o = new("horn", v, f, True)
    m = o.modifiers.new("s", "SOLIDIFY"); m.thickness = 0.008
    out.append(move(mesh_of(o), (-0.06, 0.52, -0.22), (52, 0, 8)))
    out.append(T([(-0.2, 0.2, -0.2), (-0.2, 0.36, -0.24), (-0.15, 0.47, -0.27), (-0.06, 0.52, -0.22)], [0.022, 0.02, 0.02, 0.022], 14, steps=6))
    out.append(T([(-0.2, 0.3, -0.2), (-0.16, 0.32, -0.05), (-0.08, 0.29, 0.06), (-0.06, 0.262, 0.08)], [0.012, 0.011, 0.01, 0.014], 10, steps=5))
    out.append(move(L([(0.034, -0.01), (0.036, 0.0), (0.034, 0.01)], 24), (-0.06, 0.268, 0.09), (70, 0, 20)))
    out.append(T([(0.25, 0.11, 0.05), (0.33, 0.11, 0.05), (0.335, 0.04, 0.06), (0.39, 0.035, 0.06)], [0.009, 0.009, 0.009, 0.016], 10, steps=4))
    return out


def crown():  # nobody under it
    out = [mesh_of(turned([(0.31, -0.11), (0.325, -0.105), (0.325, 0.0), (0.335, 0.1), (0.325, 0.1), (0.313, 0.0), (0.31, -0.11)], 80))]
    out += [ring(r, 0.015, (0, y, 0), n=72) for r, y in ((0.327, -0.1), (0.329, -0.02))]
    n = 8
    for i in range(n):
        a = TAU * i / n
        c, s = math.cos(a), math.sin(a)
        v = []
        for d in (-0.008, 0.008):
            for w, y in ((-0.118, 0.07), (0.118, 0.07), (0.045, 0.16), (0.018, 0.3), (-0.018, 0.3), (-0.045, 0.16)):
                r = 0.331 + d + (y - 0.07) * 0.13 - w * w * 1.5
                v.append((r * c - w * s, y, r * s + w * c))
        f = [(0, 1, 2, 3, 4, 5), (11, 10, 9, 8, 7, 6)] + [(j, (j + 1) % 6, 6 + (j + 1) % 6, 6 + j) for j in range(6)]
        out.append(mesh_of(fix(new("point", v, f)), 0.005))
        ball = L([(0, 0.034), (0.02, 0.029), (0.034, 0.008), (0.034, -0.008), (0.02, -0.029), (0, -0.034)], 18, steps=2)
        out.append(move(ball, (0.364 * c, 0.325, 0.364 * s)))
        gem = L([(0, 0.02), (0.024, 0.012), (0.034, 0)], 8)
        out.append(move(move(gem, turn=(0, 0, -90)), (0.326 * c, -0.06, 0.326 * s), (0, -math.degrees(a), 0)))
    return out


def cup():  # gone cold
    out = [L([(0, -0.15), (0.09, -0.155), (0.1, -0.17), (0.115, -0.165), (0.112, -0.145), (0.16, -0.1), (0.215, 0.0), (0.24, 0.13), (0.246, 0.15), (0.236, 0.152), (0.226, 0.12), (0.2, 0.01), (0.15, -0.085), (0.09, -0.125), (0, -0.13)], 64, steps=4)]
    out.append(T([(0.232, 0.1, 0), (0.31, 0.12, 0), (0.365, 0.06, 0), (0.345, -0.03, 0), (0.26, -0.065, 0), (0.185, -0.07, 0)], [0.015, 0.013, 0.015, 0.014, 0.012, 0.015], 12, steps=6))
    out.append(L([(0, -0.205), (0.13, -0.21), (0.14, -0.22), (0.16, -0.215), (0.28, -0.185), (0.37, -0.15), (0.372, -0.142), (0.36, -0.142), (0.27, -0.172), (0.15, -0.19), (0.12, -0.185), (0, -0.185)], 72, steps=3))
    return out


def grown(n=6, steps=6500, seed=1, feed=0.037, kill=0.06):
    """A sphere with folds grown on it by reaction and diffusion, the way stripes and brains form. Returns directions, height 0 to 1, faces."""
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=n + 1, radius=1)
    bm.verts.ensure_lookup_table()
    d = np.array([v.co[:] for v in bm.verts])
    near = np.array([([e.other_vert(v).index for e in v.link_edges] + [v.index])[:6] if len(v.link_edges) < 6 else [e.other_vert(v).index for e in v.link_edges][:6] for v in bm.verts])
    tri = np.array([[v.index for v in f.verts] for f in bm.faces])
    bm.free()
    rng = np.random.default_rng(seed)
    a, b = np.ones(len(d)), np.zeros(len(d))
    for c in d[rng.choice(len(d), 90)]:
        b[(d @ c) > 0.996] = 0.5
    for _ in range(steps):
        r = a * b * b
        a, b = a + (a[near].mean(1) - a) * 0.6 - r + feed * (1 - a), b + (b[near].mean(1) - b) * 0.27 + r - (feed + kill) * b
    h = (b - np.percentile(b, 4)) / (np.percentile(b, 96) - np.percentile(b, 4))
    return d, h.clip(0, 1), tri


def surface(p, tri, keep):
    me = bpy.data.meshes.new("grown")
    me.from_pydata(to_blender(p).tolist(), [], tri.tolist())
    me.shade_smooth()
    o = fix(bpy.data.objects.new("grown", me)); bpy.context.collection.objects.link(o)
    return mesh_of(o, keep=keep)


def brain():
    out = []
    for side in (-1, 1):
        d, h, tri = grown(seed=3 + side)
        x, y, z = d.T
        x = x * side  # outwards is positive for both halves
        bump = lambda c, w: np.exp(-((d * [side, 1, 1] - np.array(c) / np.linalg.norm(c)) ** 2).sum(1) / w)
        r = 1 + 0.17 * bump((0.75, -0.62, -0.28), 0.1) - 0.14 * bump((0.85, -0.18, -0.42), 0.02) - 0.1 * bump((0.9, -0.1, -0.1), 0.02) - 0.12 * bump((0.3, -0.9, 0.5), 0.2)
        fold = (np.sqrt(h) - 0.72) * 0.092
        wide = np.where(x > 0, 0.385, 0.018)
        p = np.column_stack([side * (0.03 + x * wide * (r + fold)), y * 0.36 * (r + fold * 1.15) * np.where(y < 0, 0.8, 1), z * 0.5 * (r + fold)])
        p[:, 1] += 0.05 - 0.07 * (p[:, 2] / 0.5) ** 2
        out.append(surface(p, tri, 0.3))
    # The small brain underneath, finely pleated, and the stem.
    v, f = [], []
    n, m = 96, 150
    for i in range(m + 1):
        t = math.pi * i / m
        for j in range(n):
            a = TAU * j / n
            q = 1 + 0.045 * abs(math.sin(t * 26 + 0.5 * math.sin(a * 2))) - 0.02
            half = 1 - 0.14 * math.exp(-(math.cos(a) * math.sin(t)) ** 2 / 0.02)
            v.append((0.25 * math.sin(t) * math.cos(a) * q, 0.135 * math.cos(t) * q * half - 0.235, 0.17 * math.sin(t) * math.sin(a) * q * half + 0.3))
    for i in range(m):
        for j in range(n):
            f.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
    out.append(mesh_of(fix(new("small", v, f, True)), keep=0.4))
    out.append(T([(0, -0.12, 0.08), (0, -0.25, 0.1), (0, -0.36, 0.15), (0, -0.5, 0.185), (0, -0.6, 0.19)], [0.08, 0.1, 0.085, 0.055, 0.05], 28, steps=6))
    return out


def eye_white():
    rim = 0.415
    prof = [(0, -0.5)] + [(0.5 * math.sin(t), -0.5 * math.cos(t)) for t in np.linspace(0.08, math.pi - math.asin(rim / 0.5 * 0.52), 60)]
    r, y = prof[-1]
    prof += [(r - 0.012, y + 0.004), (r - 0.02, y - 0.012), (r - 0.02, y - 0.05)]
    return [move(L(prof, 96), turn=(90, 0, 0))]


def eye_iris():
    n, rows = 220, 16
    rng = np.random.default_rng(5)
    k = rng.random(n // 2).repeat(2)
    v, f = [], []
    for i in range(rows + 1):
        t = i / rows
        for j in range(n):
            a = TAU * j / n
            r = 0.085 + (0.2 - 0.085) * t
            line = (0.5 + 0.5 * math.sin(a * 55 + math.sin(t * 5 + k[j] * 4) * 1.2)) * 0.011 * math.sin(t * math.pi) ** 0.5
            v.append((r * math.cos(a), r * math.sin(a), 0.405 + 0.02 * t + line + 0.012 * math.exp(-((t - 0.28) / 0.07) ** 2)))
    for i in range(rows):
        for j in range(n):
            f.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
    out = [mesh_of(fix(new("iris", v, f, True)))]
    # What held it: the nerve, and the muscles that turned it.
    out.append(T([(0, 0, -0.47), (0.0, -0.01, -0.62), (0.03, -0.05, -0.8), (0.02, -0.13, -0.98), (-0.05, -0.18, -1.12)], [0.085, 0.062, 0.055, 0.05, 0.036], 20, steps=7))
    for i in range(4):
        a = TAU * i / 4 + math.pi / 4
        c, s = math.cos(a), math.sin(a)
        path = [(0.5 * math.sin(t) * c, 0.5 * math.sin(t) * s, 0.5 * math.cos(t)) for t in (1.25, 1.5, 1.8, 2.1)] + [(0.3 * c, 0.3 * s, -0.5), (0.17 * c, 0.17 * s, -0.75)]
        path = [tuple(q * 1.012 for q in w) for w in path]
        for w in np.linspace(-0.055, 0.055, 6):
            out.append(T([(x - s * w * (1 - 0.1 * i2), y + c * w * (1 - 0.1 * i2), z) for i2, (x, y, z) in enumerate(path)], [0.009, 0.014, 0.018, 0.018, 0.014, 0.008], 8, steps=5))
    return out


def eye_pupil():
    return [move(L([(0.095, 0), (0.07, -0.03), (0, -0.045)], 48), (0, 0, 0.402), (90, 0, 0))]


def eye_veins():  # thin and wandering, from the back towards the front
    out = []
    rng = np.random.default_rng(12)
    def vein(a, t, end, r, depth):
        pts = []
        while t > end:
            pts.append((0.501 * math.sin(t) * math.cos(a), 0.501 * math.sin(t) * math.sin(a), 0.501 * math.cos(t)))
            if depth and rng.random() < 0.16 and len(pts) > 2:
                vein(a + rng.choice([-1, 1]) * 0.09, t, end + rng.random() * 0.4, r * 0.6, depth - 1)
            a += rng.normal(0, 0.05); t -= 0.07
        if len(pts) > 2:
            out.append(T(pts, [r, r * 0.35], 5, steps=3))
    for i in range(15):
        vein(TAU * i / 15 + rng.normal(0, 0.1), 2.5, 0.75 + rng.random() * 0.5, 0.0052, 2)
    return out


THINGS = [chair, door, clock, phone, key, stairs, umbrella, bell, bulb, hourglass, case, gramophone, crown, cup]
parts = {}
for make in THINGS:
    p, q, a, t = both(make())
    low, high = p.min(0), p.max(0)
    size = 1 / (high - low).max()
    p = (p - (low + high) / 2) * size
    parts[make.__name__] = shade((p, q, a, t), 0.22)
    print("MADE", make.__name__, len(t), flush=True)
# Three to look at closely. The eye comes in four parts because each is a different material.
p, q, a, t = both(brain())
parts["brain"] = shade(((p - (p.min(0) + p.max(0)) / 2), q, a, t), 0.1, 30)
for make in (eye_white, eye_iris, eye_pupil, eye_veins):
    parts[make.__name__] = shade(both(make()), 0.06)
print("MADE", {k: len(parts[k][3]) for k in ("brain", "eye_white", "eye_iris", "eye_pupil", "eye_veins")}, flush=True)
write("artifacts.bin", parts)

if "close" in sys.argv:
    look = {"brain": (paint("a", (0.75, 0.73, 0.7), 0.25), (-1.35, 0, 0), (12, 130, 0)), "heart": (paint("b", (0.22, 0.012, 0.01), 0.2), (0, -0.08, 0), (0, 0, 0))}
    for k, m in (("eye_white", (0.8, 0.78, 0.75)), ("eye_iris", (0.5, 0.28, 0.1)), ("eye_pupil", (0.005, 0.004, 0.004)), ("eye_veins", (0.25, 0.01, 0.01))):
        look[k] = (paint(k, m, 0.2), (1.25, 0, 0), (0, -35, 0))
    parts["heart"] = read("relics.bin")["heart"]
    for k, (m, at, turn_) in look.items():
        v = move(parts[k], turn=turn_)
        o = add(k, v[0], v[3].astype(int), m, at)
        o.data.normals_split_custom_set_from_vertices(to_blender(v[1]).tolist())
    preview(sys.argv[-1], (0, 0.15, 5), (0, 0, 0), size=(1800, 800), lens=44, sun=(-0.6, 0.8, 0.8))
elif "--" in sys.argv:
    plain = paint("plain", (0.42, 0.4, 0.37), 0.7)
    for i, (k, v) in enumerate(parts.items()):
        at = ((i % 7 - 3) * 1.22, 1.3 - (i // 7) * 1.25, 0)
        o = add(k, move(v, turn=(8, -28, 0))[0], v[3], plain, at)
        o.data.normals_split_custom_set_from_vertices(to_blender(move(v, turn=(8, -28, 0))[1]).tolist())
    preview(sys.argv[-1], (0, 0.75, 11), (0, 0.67, 0), size=(1800, 620), lens=44, sun=(-0.6, 0.8, 0.8))
