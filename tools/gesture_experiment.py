"""How much of a wrist gesture does a watch need to see?

    python -m venv env && env/bin/pip install torch==2.9.1 scikit-learn==1.7.2 numpy==2.3.5 huggingface_hub
    env/bin/python tools/gesture_experiment.py <folder with open_watch_without_augmentations>

Writes src/data/gestureExperiment.json for the line chart (Fig. 2) on the smart wearables page.
These are not results from the paper. Its data is not public, and its gestures are different.

Every setting below was written down before any model was trained, and nothing was tuned afterwards.

Data        OpenWatch by Bonazzi et al. (CC BY 4.0), huggingface.co/datasets/pietrobonazzi/openwatch,
            version abfe39f0cba1cab09940c34511777851a80ee045, the split without augmentations. Access
            has to be requested there. Each clip is 3 seconds of acceleration and angular velocity at
            100 Hz. The optical heart rate channel is not used, because the paper has no such channel.
Kept        The 27 gestures the dataset calls positive, while sitting, standing, or standing with the
            arm down. Left out are walking, everyday actions, recordings with two different labels,
            files in other units, and every further copy of a recording that appears more than once.
Start       The clips are cut around their strongest movement and mark no onset, so it is detected.
            Angular speed is averaged over the last 50 ms. The gesture starts at the first sample from
            which this stays above 4 times the session's rest level for 100 ms. The rest level is the
            median, over the clips of that session, of each clip's 20th percentile. No label is used.
            A recording is kept if 1.5 seconds follow its start, for every model and duration alike.
Durations   The first 0.25, 0.5, 1 and 1.5 seconds from that start. 2 seconds was left out, because
            fewer than half of the recordings are that long after their start.
Repeats     10. Each draws new people for testing (20%), validation (20%) and training (60%), and new
            starting weights. People who share copies of a recording always stay together. All models
            and durations use the same split within a repeat.
Scaling     Each channel's mean and spread, from the training recordings of that duration only.
Networks    The paper's order of layers. Its sizes are not published, so these are our own. Two 2D
            convolutions over time and channels (32 and 64 filters, 5 x 3, ReLU), a reshape, three
            stacked bidirectional layers of 64 LSTM or GRU units with dropout 0.3 between them, the
            last state of both directions, dropout 0.5, and a softmax.
Training    AdamW, learning rate 0.001, weight decay 0.0001, batches of 64, gradients clipped at 1, at
            most 80 epochs. The weights with the best validation macro F1 are kept, and training stops
            after 15 epochs without a better one. Every duration is trained on its own, from scratch.
Regression  Multinomial logistic regression on nine numbers per channel (mean, standard deviation,
            minimum, maximum, first value, last value, mean absolute change, root mean square and the
            share of time above the mean). C is 0.01, 0.1, 1 or 10, chosen on validation macro F1.
Chance      Guessing at random with the class shares of the test recordings. A class with share p then
            has an expected precision and recall of p, so its F1 is taken as p.
Score       Macro F1 on the test people. The line is the mean of the 10 repeats and the band is one
            standard deviation (n - 1) on each side. Repeats share people, so the band shows how much
            the score moves with the people and the starting weights. It is not a confidence interval.
"""
import csv
import hashlib
import json
import platform
import sys
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from importlib.metadata import version
from multiprocessing import get_context
from pathlib import Path

import numpy as np
import torch
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score
from torch import nn

RATE, DURATIONS, REPEATS = 100, [0.25, 0.5, 1, 1.5], 10
GESTURES = """clench deviate_in deviate_out double_clench double_pinch double_pinky_pinch double_snap double_spread
extend flex index_pointing peace pinch pinch_down pinch_left pinch_right pinch_up pinky_pinch rotate_in rotate_out
slide snap spiderman spread thumbs_down thumbs_up vulcan_salute""".split()
MODELS = ["lstm", "gru", "regression"]


def load(folder):
    """Every usable recording from its detected start, with its label and its group of people."""
    files = []
    for path in sorted(folder.glob("id_*/*/*.csv")):
        with open(path) as f:
            values = np.array(list(csv.reader(f))[1:], dtype=float)
        motion = values[:, 1:]
        speed = np.linalg.norm(motion[:, 3:], axis=1)
        speed = np.convolve(np.r_[np.full(4, speed[0]), speed], np.ones(5) / 5, "valid")
        files.append({
            "person": path.parts[-3], "position": path.parts[-2], "label": path.stem.replace("(1)", ""), "motion": motion, "speed": speed,
            "copy": hashlib.md5(values.tobytes()).hexdigest(), "units": np.median(np.linalg.norm(motion[:, :3], axis=1)) < 100,
        })
    counts = {"clips": len(files)}
    sessions, copies = defaultdict(list), defaultdict(list)
    for f in files:
        sessions[f["person"], f["position"]].append(np.percentile(f["speed"], 20))
        copies[f["copy"]].append(f)
    group = {f["person"]: f["person"] for f in files}
    for same in copies.values():
        names = {group[f["person"]] for f in same}
        group = {person: min(names) if g in names else g for person, g in group.items()}
    kept, taken = [], set()
    for f in files:
        same, once = copies[f["copy"]], (f["person"], f["position"], f["label"])
        if f is not same[0] or len({s["label"] for s in same}) > 1 or f["units"] or f["label"] not in GESTURES or f["position"] == "walking" or once in taken:
            continue
        taken.add(once)
        kept.append(f)
    counts["usable"] = len(kept)
    X, y, people = [], [], []
    for f in kept:
        moving = f["speed"] > 4 * np.median(sessions[f["person"], f["position"]])
        runs = np.convolve(moving, np.ones(10), "valid") == 10
        start, longest = np.argmax(runs), int(max(DURATIONS) * RATE)
        if runs.any() and start + longest <= len(f["motion"]):
            X.append(f["motion"][start:start + longest])
            y.append(GESTURES.index(f["label"]))
            people.append(group[f["person"]])
    counts |= {"recordings": len(X), "groups": len(set(people)), "gestures": len(set(y))}
    return np.array(X, dtype=np.float32), np.array(y), np.array(people), counts


def split(people, repeat):
    names = np.random.default_rng(repeat).permutation(np.unique(people))
    fifth = round(len(names) / 5)
    test, valid = np.isin(people, names[:fifth]), np.isin(people, names[fifth:2 * fifth])
    return ~test & ~valid, valid, test


class Network(nn.Module):
    def __init__(self, kind):
        super().__init__()
        self.filters = nn.Sequential(nn.Conv2d(1, 32, (5, 3), padding="same"), nn.ReLU(), nn.Conv2d(32, 64, (5, 3), padding="same"), nn.ReLU())
        self.memory = {"lstm": nn.LSTM, "gru": nn.GRU}[kind](64 * 6, 64, num_layers=3, bidirectional=True, batch_first=True, dropout=0.3)
        self.out = nn.Sequential(nn.Dropout(0.5), nn.Linear(128, len(GESTURES)))

    def forward(self, x):
        x = self.filters(x[:, None]).permute(0, 2, 1, 3).flatten(2)
        last = self.memory(x)[1]
        last = last[0] if isinstance(last, tuple) else last
        return self.out(torch.cat([last[-2], last[-1]], dim=1))


def score(truth, guess):
    return float(f1_score(truth, guess, labels=range(len(GESTURES)), average="macro", zero_division=0))


def train(kind, parts, seed, epochs=80):
    torch.manual_seed(seed)
    (X, y), (Xv, yv), (Xt, yt) = [(torch.from_numpy(x), torch.from_numpy(t)) for x, t in parts]
    model = Network(kind)
    steps = torch.optim.AdamW(model.parameters(), lr=1e-3, weight_decay=1e-4)
    best, waited, kept = -1, 0, None
    for epoch in range(epochs):
        model.train()
        for batch in torch.randperm(len(X)).split(64):
            steps.zero_grad()
            nn.functional.cross_entropy(model(X[batch]), y[batch]).backward()
            nn.utils.clip_grad_norm_(model.parameters(), 1)
            steps.step()
        model.eval()
        with torch.no_grad():
            now = score(yv, model(Xv).argmax(1))
        if now > best:
            best, waited, kept, at = now, 0, {k: v.clone() for k, v in model.state_dict().items()}, epoch + 1
        else:
            waited += 1
            if waited == 15:
                break
    model.load_state_dict(kept)
    with torch.no_grad():
        return score(yt, model(Xt).argmax(1)), {"validation": best, "epoch": at}


def summary(X):
    change, mean = np.abs(np.diff(X, axis=1)).mean(1), X.mean(1)
    return np.concatenate([mean, X.std(1), X.min(1), X.max(1), X[:, 0], X[:, -1], change, np.sqrt((X ** 2).mean(1)), (X > mean[:, None]).mean(1)], axis=1)


def regress(parts):
    parts = [(summary(x), t) for x, t in parts]
    middle, spread = parts[0][0].mean(0), parts[0][0].std(0) + 1e-8
    (X, y), (Xv, yv), (Xt, yt) = [((x - middle) / spread, t) for x, t in parts]
    fits = [(c, LogisticRegression(C=c, max_iter=5000).fit(X, y)) for c in (0.01, 0.1, 1, 10)]
    best, c, model = max(((score(yv, m.predict(Xv)), c, m) for c, m in fits), key=lambda f: f[0])
    return score(yt, model.predict(Xt)), {"validation": best, "C": c}


def run(job):
    folder, repeat, duration, kind = job
    torch.set_num_threads(1)
    X, y, people, _ = load(folder)
    masks = split(people, repeat)
    X = X[:, :int(duration * RATE)]
    middle, spread = X[masks[0]].mean((0, 1)), X[masks[0]].std((0, 1))
    parts = [((X[m] - middle) / spread, y[m]) for m in masks]
    result, notes = regress(parts) if kind == "regression" else train(kind, parts, repeat)
    return {"repeat": repeat, "duration": duration, "model": kind, "f1": result, **notes}


def main():
    folder = Path(sys.argv[1]) / "open_watch_without_augmentations"
    _, y, people, counts = load(folder)
    jobs = [(folder, r, d, m) for r in range(REPEATS) for d in sorted(DURATIONS, reverse=True) for m in MODELS]
    runs = []
    with ProcessPoolExecutor(6, mp_context=get_context("spawn")) as pool:
        for done in pool.map(run, jobs):
            runs.append(done)
            print(len(runs), "of", len(jobs), flush=True)
    shares = [np.bincount(y[split(people, r)[2]], minlength=len(GESTURES)) / split(people, r)[2].sum() for r in range(REPEATS)]
    lines = {m: [{"seconds": d, "mean": float(np.mean(s)), "sd": float(np.std(s, ddof=1))} for d in DURATIONS for s in [[r["f1"] for r in runs if r["model"] == m and r["duration"] == d]]] for m in MODELS}
    sizes = [[int(m.sum()) for m in split(people, r)] for r in range(REPEATS)]
    out = {
        "dataset": {"name": "OpenWatch", "version": "abfe39f0cba1cab09940c34511777851a80ee045", "license": "CC BY 4.0", **counts},
        "versions": {"python": platform.python_version(), **{p: version(p) for p in ("torch", "scikit-learn", "numpy")}},
        "lines": lines, "chance": float(np.mean([s.mean() for s in shares])), "splitSizes": sizes,
        "runs": sorted(runs, key=lambda r: (MODELS.index(r["model"]), r["duration"], r["repeat"])),
    }
    path = Path(__file__).parents[1] / "src/data/gestureExperiment.json"
    path.write_text(json.dumps(out, indent=1) + "\n")
    print(json.dumps(counts), json.dumps(lines, indent=1), out["chance"])


if __name__ == "__main__":
    main()
