"""Furniture for inhabited courtyards, terraced parking bays and the marina."""

from math import cos, sin, tau
from random import Random

from coastlib import (
    HEDGE,
    PAINT,
    STONE,
    TIMBER,
    brass,
    bulb,
    cream,
    stone,
    teak,
)
from groves import tuft
from mathutils import Vector

limestone = (0xD2B792, STONE)
pale = 0xFFEED9
cast = 0x304147
red = 0xD4512A
walnut = (0x924E2D, TIMBER)
canopy = (0xF5DFC7, PAINT)


def lamp(m, lod, index):
    count = [9, 6, 4][lod]
    m.rod((0, 0, -0.496), (0, 0, 3.8), 0.079, cast, 0.062, n=count)
    if lod != 2:
        m.lathe(
            (0, 0, 0),
            (0, 0, 1),
            [(-0.367, 0.277), (0.169, 0.281), (0.262, 0.161), (0.83, 0.126), (0.92, 0.182), (1.095, 0.071)],
            cast,
            count,
        )
        m.lathe((0, 0, 3.477), (0, 0, 1), [(0, 0.079), (0.27, 0.196), (0.313, 0.316)], cast, count)
    m.rod((0, 0, 3.779), (0, 0, 4.413), 0.239, bulb, 0.346, n=6, smooth=False)
    m.rod((0, 0, 4.408), (0, 0, 4.627), 0.413, cast, 0.081, n=count, smooth=False)
    if not lod:
        for i in range(6):
            t = tau * i / 6
            m.rod(
                (0.227 * cos(t), 0.227 * sin(t), 3.765),
                (0.337 * cos(t), 0.337 * sin(t), 4.413),
                0.027,
                cast,
                n=4,
            )
        m.ball((0, 0, 4.704), (0.086, 0.086, 0.117), brass, 7, 3)
        m.rod((0, 0, 3.681), (0, 0, 3.748), 0.191, brass)


def planter(m, lod, index):
    rng = Random(index + 51)
    m.box((0, 0, -0.769), (3.683, 1.017, 2.77), limestone)
    m.box((0, 0, 0.636), (3.877, 1.162, 0.174), pale, cut=0.074 if not lod else 0)
    if lod == 2:
        m.box((0, 0, 1.0), (3.43, 0.97, 0.86), 0x49722E)
        return
    m.box((0, 0, 0.71), (3.557, 0.916, 0.118), 0x503428)
    for i in range(6):
        x = -1.477 + i * 0.588
        tuft(
            m,
            rng,
            Vector((x, 0, 1.051)),
            (0.514, 0.57, 0.694 + rng.random() * 0.169),
            (0x4C732D if i % 2 else 0x67812F, HEDGE),
            7 if not lod else 5,
            4 if not lod else 2,
            0.224,
        )
        if lod:
            continue
        for sign in (-1, 1):
            t = rng.random()
            for j in range(3):
                m.ball(
                    (x + 0.167 * j - 0.172, sign * (0.382 + j * 0.022), 1.37 + t * 0.22 - j * 0.046),
                    (0.094, 0.071, 0.11),
                    0xEE3448 if i % 2 else 0xFF8E43,
                    5,
                    3,
                )


def apron(m, lod, index):
    m.box((0, 0, -2.116), (7.81, 6.506, 4.122), stone)
    m.box((0, 0, -0.071), (7.955, 6.688, 0.144), 0x91857A)
    m.box((0, 3.168, 0.214), (7.95, 0.378, 0.469), limestone)
    if lod == 2:
        return
    for x in [-3.319, 0, 3.319]:
        m.box((x, -0.214, 0.016), (0.081, 5.922, 0.032), pale)
    for x in (-1.691, 1.691):
        m.box((x, 2.023, 0.081), (1.483, 0.268, 0.169), 0xB9AC9C)
        if lod:
            continue
        m.ball((x, -0.063, 0.008), (1.27, 2.39, 0.006), 0x383633, 13, 3, False)


def parasol(m, x, y, lod):
    m.rod((x, y, 0.04), (x, y, 3.105), 0.047, cast, n=7 if not lod else 4)
    m.rod((x, y, 1.082), (x, y, 1.172), 0.682, pale, n=10)
    if lod < 2:
        m.rod((x, y, 0), (x, y, 1.081), 0.114, cast, n=6)
        for i in range(3):
            a = tau * i / 3
            c = cos(a)
            s = sin(a)
            X = x + 1.062 * c
            Y = y + 1.062 * s
            m.box((X, Y, 0.663), (0.611, 0.711, 0.123), teak, (0, 0, a))
            m.box((X + c * 0.292, Y + s * 0.292, 1.052), (0.081, 0.721, 0.698), walnut, (0, 0, a))
            if lod == 0:
                for side in (-1, 1):
                    for k in (-1, 1):
                        m.box(
                            (
                                X + 0.233 * k * c + 0.311 * s * side,
                                Y + 0.233 * k * s - 0.311 * c * side,
                                0.311,
                            ),
                            (0.059, 0.057, 0.612),
                            cast,
                        )

    def ring(r, z):
        return [(x + cos(tau * i / 12) * r, y + sin(tau * i / 12) * r, z) for i in range(12)]

    m.skin(
        [ring(1.996, 2.38), ring(2, 2.577), ring(1.241, 2.952), ring(0.056, 3.238)],
        lambda j, i: canopy if i % 2 else cream,
        caps=False,
    )
    if not lod:
        for a, b in zip(ring(2.0, 2.55), ring(0.0, 3.087)):
            m.rod(a, b, 0.027, cast, n=4)
        m.ball((x, y, 3.249), (0.083, 0.084, 0.093), brass, 6, 3)


def tavola(m, lod, index):
    m.box((0, 0, -2.636), (10.664, 5.972, 5.216), limestone)
    m.box((0, 0, -0.061), (10.859, 6.113, 0.124), pale)
    for s in (-1, 1):
        m.box((s * 5.236, 0, 0.141), (0.237, 6.006, 0.309), limestone)
        parasol(m, 2.466 * s, 0, lod)
    m.box((0, 2.91, 0.307), (10.76, 0.262, 0.652), stone)
    if lod < 2:
        m.box((0, 2.89, 0.673), (10.927, 0.34, 0.12), pale)
        for i in range(7):
            x = -4.85 + i * 1.617
            m.box((x, 2.876, 0.948), (0.079, 0.067, 0.52), cast)
        m.box((0, 2.876, 1.196), (10.111, 0.07, 0.095), cast)
