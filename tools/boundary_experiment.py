"""Measures what Dice and HD95 say about altered copies of one tumor mask (Fig. 2).

Mask        The reference mask of the film in Fig. 1, UPENN-GBM-00096_11, labels 1 and 4
            (tumor core), UPenn-GBM, https://doi.org/10.7937/TCIA.709X-DN49, CC BY 4.0.
            Nothing here comes from the paper or from a trained network.

Every setting below was written down before any metric was computed. No copy is left out.

Too small   Every voxel within d mm of the outside is removed (Euclidean erosion), d = 1 to 6.
Too large   Every voxel within d mm of the mask is added (Euclidean dilation), d = 1 to 6.
            The copies are not cut at the edge of the brain.
Shifted     The mask is moved d mm towards the back of the head (+y), d = 1 to 6.
Stray       The mask is unchanged and one ball is added. Two volumes, 1% and 5% of the
            mask, each at gaps of 10, 30 and 50 mm. The ball's center lies on the ray from
            the center of the mask through the center of the brain, at the first point where
            the gap is reached. The ball must lie fully inside the brain and off the mask.
            1% was included because a region that small can fall below the 95th percentile.

Dice        2 |A and B| / (|A| + |B|).
Surface     Mask voxels with at least one of their 6 face neighbors outside the mask.
HD95        The 95th percentile (linear interpolation) of the distances from each surface
            voxel to the nearest surface voxel of the other mask, taken in each direction.
            The larger of the two is used. Distances are in mm, from the voxel spacing.
            A second implementation with a k-d tree has to give the same values.

Labeled     The stray copy with the highest HD95, and the too small copy whose Dice is
            closest to it.

Run with    python tools/boundary_experiment.py <T1GD.nii.gz> <segm.nii.gz> [--fit]
            --fit only checks that the stray regions fit, and computes no metric.
"""
import json
import platform
import sys

import nibabel as nib
import numpy as np
import scipy
from scipy import ndimage
from scipy.spatial import cKDTree

STEPS = [1, 2, 3, 4, 5, 6]
SHIFT = (0, 1, 0)
SHARES, GAPS = [0.01, 0.05], [10, 30, 50]

scan, labels = nib.load(sys.argv[1]), nib.load(sys.argv[2])
spacing = np.array(labels.header.get_zooms()[:3], float)
label = np.asarray(labels.dataobj).astype(int)
mask = (label == 1) | (label == 4)
pieces, _ = ndimage.label(np.asarray(scan.dataobj) > 0)
brain = pieces == np.bincount(pieces.ravel())[1:].argmax() + 1
box = tuple(slice(a, b + 1) for a, b in zip(np.argwhere(brain).min(0), np.argwhere(brain).max(0)))
mask, brain = np.pad(mask[box], 10), np.pad(brain[box], 10)  # the rest of the scan is empty
grid = np.stack(np.indices(mask.shape), -1) * spacing
distance = lambda where: ndimage.distance_transform_edt(where, sampling=spacing)
outside, inside = distance(~mask), distance(mask)
volume = float(np.prod(spacing))


def stray(share, gap):
    radius = (3 * share * mask.sum() * volume / (4 * np.pi)) ** (1 / 3)
    start, end = (grid[m].mean(0) for m in (mask, brain))
    ray = (end - start) / np.linalg.norm(end - start)
    for far in np.arange(0, 200, 0.25):
        center = start + ray * far
        near = tuple(slice(max(int(c // s - radius // s - 1), 0), int(c // s + radius // s + 3)) for c, s in zip(center, spacing))
        inner = np.linalg.norm(grid[near] - center, axis=-1) <= radius
        if outside[near][inner].min() >= gap:
            break
    ball = np.zeros_like(mask)
    ball[near] = inner
    assert not (ball & mask).any() and not (ball & ~brain).any(), "does not fit"
    return ball


def edge(m):
    return m & ~ndimage.binary_erosion(m, ndimage.generate_binary_structure(3, 1))


def measure(m):
    a, b = edge(mask), edge(m)
    ways = [np.percentile(distance(~y)[x], 95) for x, y in ((a, b), (b, a))]
    tree = [np.percentile(cKDTree(np.argwhere(y) * spacing).query(np.argwhere(x) * spacing)[0], 95) for x, y in ((a, b), (b, a))]
    assert np.allclose(ways, tree)
    return 2 * float((mask & m).sum()) / float(mask.sum() + m.sum()), ways


strays = [(share, gap, stray(share, gap)) for share in SHARES for gap in GAPS]
print("the stray regions fit", [(s, g, int(b.sum()), round(float(outside[b].min()), 2)) for s, g, b in strays])
if "--fit" in sys.argv:
    sys.exit()

copies = [("Too small", {"distance": d}, inside > d) for d in STEPS]
copies += [("Too large", {"distance": d}, outside <= d) for d in STEPS]
for d in STEPS:
    moved = np.roll(mask, np.round(np.array(SHIFT) * d / spacing).astype(int), (0, 1, 2))
    assert moved.sum() == mask.sum() and not moved[:, :10].any()  # nothing was cut off or wrapped around
    copies.append(("Shifted", {"distance": d}, moved))
copies += [("Stray region", {"share": s, "gap": g, "strayVolume": int(b.sum()), "measuredGap": round(float(outside[b].min()), 2)}, mask | b) for s, g, b in strays]

rows = []
for kind, settings, m in copies:
    dice, (missed, added) = measure(m)
    rows.append({"kind": kind, **settings, "volume": int(m.sum()), "dice": round(dice, 4), "hd95": round(max(missed, added), 2), "referenceToCopy": round(missed, 2), "copyToReference": round(added, 2)})
    print(rows[-1])
far = max((r for r in rows if r["kind"] == "Stray region"), key=lambda r: r["hd95"])
near = min((r for r in rows if r["kind"] == "Too small"), key=lambda r: abs(r["dice"] - far["dice"]))
json.dump({
    "source": "UPENN-GBM-00096_11, tumor core (labels 1 and 4), https://doi.org/10.7937/TCIA.709X-DN49, CC BY 4.0",
    "spacingMm": spacing.tolist(), "maskVolumeMm3": float(mask.sum() * volume),
    "settings": {"distancesMm": STEPS, "shiftDirection": "+y, towards the back of the head", "strayShares": SHARES, "strayGapsMm": GAPS},
    "metrics": {"dice": "2|A and B| / (|A| + |B|)", "hd95": "larger of the two directed 95th percentiles of surface distance in mm, surfaces by face neighbors"},
    "software": {"python": platform.python_version(), "numpy": np.__version__, "scipy": scipy.__version__, "nibabel": nib.__version__},
    "labeledBy": "the stray copy with the highest HD95, and the too small copy with the closest Dice",
    "labeled": [rows.index(far), rows.index(near)],
    "copies": rows,
}, open("src/data/boundaryExperiment.json", "w"), indent=2)
