"""Prepares the scan behind the film on the brain tumor segmentation page.

Source      UPenn-GBM, The Cancer Imaging Archive, https://doi.org/10.7937/TCIA.709X-DN49
Paper       Bakas et al., Scientific Data 9, 453 (2022), https://doi.org/10.1038/s41597-022-01560-7
License     Creative Commons Attribution 4.0 (CC BY 4.0)
Scan        UPENN-GBM-00096_11, T1 with gadolinium contrast (T1GD)
Mask        images_segm, the labels reviewed by neuroradiologists. The film uses the
            tumor core, label 1 (necrotic) and label 4 (enhancing). Label 2, the
            swelling around the tumor, is left out.
As released Skull stripped, aligned to the SRI24 atlas, 240 x 240 x 155 voxels of 1 mm,
            axes running left, posterior, superior.
Changes     Cropped to the brain, without the few specks that are not joined to it. Shown
            in 8 bits, black at 0 and white at the 99.7th percentile of the brain.
            Every picture in the film uses this one window.

Matches     Every brain voxel within 5% of the intensity of SEED, computed on the
            original values. None are placed by hand and none are left out.
Patches     13 x 13 voxels in one axial slice, centered on SEED and TWIN. A search over
            every slice ranked this pair among the most alike in the scan, and both sit
            fully inside the brain.
Surface     Marching cubes at 1 mm spacing on the mask after a Gaussian of 0.6 voxels.

Run with    python tools/brain_example.py <T1GD.nii.gz> <segm.nii.gz>
"""
import base64
import gzip
import json
import sys

import nibabel as nib
import numpy as np
from scipy import ndimage
from skimage import measure

SEED, TWIN, TOLERANCE, HALF = (125, 125, 93), (120, 84, 93), 0.05, 6

scan, labels = nib.load(sys.argv[1]), nib.load(sys.argv[2])
assert scan.shape == labels.shape == (240, 240, 155)
assert np.allclose(scan.affine, labels.affine) and nib.aff2axcodes(scan.affine) == ("L", "P", "S")
assert np.allclose(scan.header.get_zooms(), 1)
volume = np.asarray(scan.dataobj).astype(float)
label = np.asarray(labels.dataobj).astype(int)
pieces, _ = ndimage.label(volume > 0)
brain = pieces == np.bincount(pieces.ravel())[1:].argmax() + 1
tumor = (label == 1) | (label == 4)

at = np.argwhere(brain)
low, high = at.min(0) - 5, at.max(0) + 6  # room for the smooth surface
crop = tuple(slice(a, b) for a, b in zip(low, high))
white = np.percentile(volume[brain], 99.7)
shown = np.clip(np.round(volume / white * 255), 0, 255).astype(np.uint8)
shown[~brain] = 0
shown[brain & (shown == 0)] = 1  # zero stays reserved for outside the brain

match = brain & (np.abs(volume - volume[SEED]) <= TOLERANCE * volume[SEED])
assert tumor[SEED] and match[TWIN] and label[TWIN] == 0


def patch(center):
    x, y, z = center
    return volume[x - HALF:x + HALF + 1, y - HALF:y + HALF + 1, z]


one, two = patch(SEED), patch(TWIN)
assert one.min() > 0 and two.min() > 0 and not tumor[TWIN[0] - HALF:TWIN[0] + HALF + 1, TWIN[1] - HALF:TWIN[1] + HALF + 1, TWIN[2]].any()


def pack(values, kind):
    return base64.b64encode(np.asarray(values, dtype=kind).tobytes()).decode()


# The mask outline of each slice, from the top down, in steps of 1/8 voxel.
outlines, slices = [], []
for z in np.flatnonzero(tumor.any((0, 1)))[::-1]:
    for line in measure.find_contours(tumor[:, :, z].astype(float), 0.5):
        if len(line) > 8:
            outlines.append(line - low[:2])
            slices.append([int(z - low[2]), len(line)])

soft = ndimage.gaussian_filter(tumor.astype(np.float32), 0.6)
points, faces, _, _ = measure.marching_cubes(soft, 0.5, spacing=(1.0, 1.0, 1.0))
solid = soft >= 0.5
dice = 2 * (solid & tumor).sum() / (solid.sum() + tumor.sum())
edge = tumor ^ ndimage.binary_erosion(tumor)
shift = ndimage.distance_transform_edt(~edge)[tuple(np.round(points).astype(int).T)]

with open("public/data/brain-scan.bin", "wb") as f:
    f.write(gzip.compress(shown[crop].transpose(2, 1, 0).tobytes(), 9, mtime=0))
json.dump({
    "source": "UPenn-GBM, scan UPENN-GBM-00096_11, T1GD, https://doi.org/10.7937/TCIA.709X-DN49, CC BY 4.0, cropped and shown in 8 bits",
    "size": [int(b - a) for a, b in zip(low, high)],
    "seed": [int(v) for v in np.array(SEED) - low],
    "twin": [int(v) for v in np.array(TWIN) - low],
    "half": HALF,
    "matches": pack(np.argwhere(match) - low, np.uint8),
    "within": pack(tumor[match], np.uint8),  # which of them lie in the tumor core
    "slices": slices,
    "outlines": pack(np.round(np.concatenate(outlines) * 8), np.uint16),
    "points": pack(np.round((points - low) * 64), np.uint16),
    "faces": pack(faces, np.uint16),
}, open("src/scripts/brain-example.json", "w"), separators=(",", ":"))

print("brain voxels", brain.sum(), "| not drawn", (volume > 0).sum() - brain.sum(), "| tumor core voxels", tumor.sum(), "| white at", round(white))
print("seed", SEED, volume[SEED], "label", label[SEED], "| twin", TWIN, volume[TWIN], "label", label[TWIN])
print("matches", match.sum(), "| in tumor core", (match & tumor).sum(), "| in swelling", (match & (label == 2)).sum(), "| outside every label", (match & (label == 0)).sum())
print("patch correlation", round(np.corrcoef(one.ravel(), two.ravel())[0, 1], 3), "| mean difference", round(np.abs(one - two).mean() / white * 100, 1), "% of white")
print("surface", len(points), "points |", len(faces), "faces | overlap with the mask (Dice)", round(dice, 4), "| volume", round(solid.sum() / tumor.sum(), 4), "| farthest from the mask edge", round(shift.max(), 2), "mm")
