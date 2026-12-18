"""Flyby • Northings are measured from the first headland. Metres throughout."""

import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator
from pathlib import Path
import json

root = Path(__file__).resolve().parents[1]
# East, north, target height, half-width of valley / amount of open water.
knots = np.array(
    [
        [0, 0, 168, 695],
        [0, 330, 168, 628],
        [86, 870, 168, 595],
        [390, 1610, 191, 698],
        [482, 2260, 161, 500],
        [120, 2920, 134, 355],
        [-690, 3550, 148, 340],
        [-1080, 4300, 211, 550],
        [-830, 4960, 266, 440],
        [14, 5450, 305, 290],
        [1090, 5720, 330, 235],
        [1760, 6270, 353, 340],
        [1750, 7000, 316, 300],
        [1030, 7540, 295, 340],
        [200, 7820, 372, 305],
        [-182, 8520, 472, 315],
        [380, 9430, 600, 340],
        [1560, 9960, 706, 282],
        [2010, 10600, 790, 252],
        [1760, 11380, 890, 245],
        [680, 11920, 1024, 215],
        [-400, 11800, 1120, 270],
        [-1460, 11930, 1195, 285],
        [-2140, 12780, 1304, 255],
        [-2030, 13610, 1372, 215],
        [-1260, 14150, 1290, 198],
        [-660, 14770, 1138, 254],
        [-1247, 15674, 1000, 313],
        [-2265, 16060, 895, 255],
        [-2880, 16770, 810, 290],
        [-2490, 17515, 715, 340],
        [-1460, 17826, 568, 375],
        [-235, 17793, 443, 385],
        [685, 18268, 365, 420],
        [900, 19185, 311, 290],
        [371, 19830, 260, 305],
        [-538, 20125, 184, 378],
        [-950, 20845, 128, 560],
        [-478, 21610, 131, 695],
        [659, 21970, 167, 520],
        [1580, 22600, 153, 387],
        [1850, 23410, 119, 380],
        [1180, 24145, 135, 438],
        [168, 24445, 205, 502],
        [-644, 24939, 186, 414],
        [-1310, 25860, 140, 780],
        [-1530, 27000, 115, 950],
    ],
    float,
)


def sample(k, spacing):
    p = np.r_[0, np.cumsum(np.linalg.norm(np.diff(k[:, :2], axis=0), axis=1))]
    a = np.arange(0, p[-1], 1.0)
    xy = CubicSpline(p, k[:, :2])(a)
    arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(xy, axis=0), axis=1))]
    d = np.arange(0, arc[-1], spacing)
    t = np.interp(d, arc, a)
    return np.column_stack(
        [xy[:, i][np.round(t).astype(int)] for i in [0, 1]]
        + [PchipInterpolator(p, k[:, i])(t) for i in [2, 3]]
    )


# Slight arc compression past the first two gates keeps the crossing and the coastline fixed.
length = len(sample(knots, 1))
knots[2:, :2] = knots[1, :2] + (knots[2:, :2] - knots[1, :2]) * (32445 - 330) / (
    length - 330
)
spine = sample(knots, 1)
take = np.r_[0, np.linspace(330, len(spine) - 1, 60).astype(int)]
points = spine[take, :3].round(1)
points[1, :2] = [0, 330]
# The knots above determine the watershed as well as the route. Flight levels are
# surveyed independently to leave room for the viaduct and a low dash over the keys.
points[:, 2] = [
    168,
    168,
    173,
    157,
    133,
    108,
    100,
    124,
    166,
    150,
    185,
    211,
    205,
    156,
    165,
    182,
    220,
    288,
    366,
    447,
    538,
    624,
    709,
    760,
    846,
    920,
    950,
    990,
    1105,
    1240,
    1320,
    1210,
    1060,
    930,
    800,
    688,
    607,
    522,
    426,
    309,
    220,
    150,
    120,
    92,
    115,
    136,
    121,
    86,
    75,
    81,
    116,
    143,
    114,
    85,
    72,
    108,
    143,
    117,
    89,
    78,
    91,
]
if __name__ == "__main__":
    print(length, len(spine), np.linalg.norm(np.diff(points, axis=0), axis=1).sum())
    for i, p in enumerate(points):
        print(i, *p)
    (root / "src" / "route.json").write_text(
        "[\n  " + ",\n  ".join(json.dumps(list(p)) for p in points) + "\n]\n"
    )
