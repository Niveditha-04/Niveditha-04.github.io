"""Scores three fictional resumes against one fictional job with TF-IDF and cosine similarity.

    python -m venv env && env/bin/pip install nltk==3.9.1 scikit-learn==1.10.0 numpy==2.6.0
    env/bin/python tools/resume_experiment.py

Writes src/data/resumeExperiment.json for the film (Fig. 1) and src/data/wordingExperiment.json
for the line chart (Fig. 2). Both use the one model fitted below.

Every setting below was written down before any score was computed, and the documents were not
changed afterwards.

Documents   Ten short texts, all made up. The job, three resumes, five background texts, and Resume B
            with all five phrases reworded, so that the model knows every word of both wordings. The
            last six are never ranked. The labels ("Resume A") are not part of a text.
Words       The steps the paper lists, in its order. Lowercase, punctuation removed, split into
            words, stop words removed (scikit-learn's English list), then the Snowball stemmer,
            so that "analyze" and "analyzing" count as one term.
Weights     The paper's formula with no smoothing and no length scaling.
            weight(t, d) = count(t, d) * ln(N / df(t)), with N = 10. Fitted once and never again.
Score       Cosine similarity between the full weight vectors of the whole texts. The entity
            annotations play no part in it.
Angle       arccos(score) in degrees.
Copy test   Resume text repeated twice, with the vocabulary and document counts kept fixed.
Wording     Each of five phrases in Resume B is kept or replaced, which gives 2^5 = 32 versions. Each
            is scored with the fitted model against the unchanged job. Resume A is the keyword resume
            it is compared with. Comparisons use full precision, and a tie is a difference below 1e-12.
Check       The ranking is computed again with every combination of stop word removal and stemming.

In the film the job's vector is the vertical axis, and every resume stands at its computed angle
from it. The direction around that axis is free, and is chosen only so that the vectors can be
told apart. Angles between two resumes are therefore not shown truthfully. All vectors are drawn
at one length, because cosine similarity ignores length, except in the copy test, which doubles it.
"""
import json
import math
import platform
import re
from collections import Counter
from importlib.metadata import version
from pathlib import Path

import numpy as np
from nltk.stem.snowball import SnowballStemmer
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS

DOCUMENTS = {
    "job": ["Job description", """Data Analyst
Seeking a Data Analyst with experience in SQL, Python, statistical analysis, data visualization and demand forecasting. Responsibilities include developing dashboards, analyzing datasets, identifying trends and communicating business insights to stakeholders."""],
    "A": ["Resume A", """Alex Morgan
Career objective: Data Analyst.
Skills: SQL, Python, statistical analysis, data visualization, dashboard development.
Currently learning SQL and Python. Interested in statistical analysis, data visualization, dashboard development, analyzing datasets and communicating business insights.
No professional analytics experience."""],
    "B": ["Resume B", """Jamie Taylor
Data Analyst with three years of professional experience.
Used SQL and Python to analyze customer datasets, developed dashboards and communicated business insights to stakeholders. Work included statistical analysis, demand forecasting and data visualization."""],
    "C": ["Resume C", """Casey Jordan
Three years of professional experience in commercial intelligence.
Queried relational databases, automated reporting workflows with scripts, investigated purchasing patterns, built interactive reports and presented actionable recommendations to leadership."""],
    "4": ["Graphic Designer", "Created brand identities, illustrations, typography systems and marketing materials for creative agencies."],
    "5": ["Mechanical Engineer", "Designed mechanical components, conducted thermal simulations and improved manufacturing processes."],
    "6": ["Human Resources Specialist", "Coordinated employee onboarding, recruitment operations, payroll administration and workplace engagement."],
    "7": ["Financial Accountant", "Prepared financial statements, reconciled accounts, managed budgets and supported regulatory audits."],
    "8": ["Laboratory Researcher", "Conducted biological experiments, prepared chemical samples, maintained laboratory equipment and recorded experimental observations."],
}
# The same meaning in other words. Each phrase stands once in Resume B and is also in the job.
REPLACEMENTS = [
    ("data visualization", "graphical data presentation"),
    ("statistical analysis", "analysis using statistical methods"),
    ("dashboards", "interactive data displays"),
    ("demand forecasting", "predicting future demand"),
    ("stakeholders", "interested parties"),
]


def reworded(replaced):  # Resume B with the phrases at these places replaced
    text = DOCUMENTS["B"][1]
    for i in replaced:
        old, new = REPLACEMENTS[i]
        assert text.count(old) == 1 and old in DOCUMENTS["job"][1]
        text = text.replace(old, new)
    return text


DOCUMENTS["reworded"] = ["Resume B, fully reworded", reworded(range(5))]
# Marked by hand to show the idea of entity recognition. No model produced them.
ENTITIES = {
    "A": {"name": ["Alex Morgan"], "designation": ["Data Analyst"], "skills": ["SQL", "Python", "statistical analysis", "data visualization", "dashboard development"]},
    "B": {"name": ["Jamie Taylor"], "designation": ["Data Analyst"], "skills": ["SQL", "Python", "dashboards", "statistical analysis", "demand forecasting", "data visualization"]},
    "C": {"name": ["Casey Jordan"], "designation": [], "skills": ["relational databases", "scripts", "interactive reports"]},
}
RESUMES = ["A", "B", "C"]
stem = SnowballStemmer("english").stem


def terms(text, stops=True, stems=True):
    words = re.findall(r"[a-z]+", text.lower())
    if stops:
        words = [w for w in words if w not in ENGLISH_STOP_WORDS]
    return [stem(w) for w in words] if stems else words


def fit(stops=True, stems=True):
    counts = {key: Counter(terms(text, stops, stems)) for key, (_, text) in DOCUMENTS.items()}
    vocabulary = sorted(set().union(*counts.values()))
    df = {t: sum(t in c for c in counts.values()) for t in vocabulary}
    idf = np.array([math.log(len(counts) / df[t]) for t in vocabulary])
    vector = lambda c: np.array([c[t] for t in vocabulary]) * idf
    return counts, vocabulary, df, vector


def cosine(a, b):
    return float(a @ b / (np.linalg.norm(a) * np.linalg.norm(b)))


def scores(stops=True, stems=True):
    counts, _, _, vector = fit(stops, stems)
    return {key: cosine(vector(counts["job"]), vector(counts[key])) for key in RESUMES}


counts, vocabulary, df, vector = fit()
weights = {key: vector(c) for key, c in counts.items()}
result = scores()
angle = {key: math.degrees(math.acos(s)) for key, s in result.items()}
order = sorted(RESUMES, key=lambda key: -result[key])


def surface(term):  # how a stem is written, in the job when it is there, and otherwise most often
    texts = [DOCUMENTS["job"][1]] if term in counts["job"] else [text for _, text in DOCUMENTS.values()]
    forms = Counter(w for text in texts for w in re.findall(r"[a-z]+", text.lower()) if stem(w) == term)
    return min(forms, key=lambda w: (-forms[w], w))


def share(key):  # how much of the score each term brings
    part = weights["job"] * weights[key] / (np.linalg.norm(weights["job"]) * np.linalg.norm(weights[key]))
    return {vocabulary[i]: round(float(part[i]), 4) for i in np.argsort(-part) if part[i] > 0}


twice = {}
for key in RESUMES:
    v = vector(Counter(terms(DOCUMENTS[key][1] + "\n" + DOCUMENTS[key][1])))
    twice[key] = {"similarity": cosine(weights["job"], v), "length": float(np.linalg.norm(v)), "lengthOnce": float(np.linalg.norm(weights[key]))}
    assert abs(twice[key]["similarity"] - result[key]) < 1e-12 and abs(twice[key]["length"] / twice[key]["lengthOnce"] - 2) < 1e-12

# Fig. 2. Every combination of the five replacements.
variations = []
for mask in range(32):
    replaced = [i for i in range(5) if mask >> i & 1]
    text = reworded(replaced)
    assert set(terms(text)) <= set(vocabulary)
    score = cosine(weights["job"], vector(Counter(terms(text))))
    gap = score - result["A"]
    variations.append({"replaced": replaced, "count": len(replaced), "text": text, "similarity": score, "against": "tied" if abs(gap) < 1e-12 else "above" if gap > 0 else "below"})
variations.sort(key=lambda v: (v["count"], v["replaced"]))
assert len({v["text"] for v in variations}) == 32 and variations[0]["similarity"] == result["B"]
summary = []
for n in range(6):
    group = [v for v in variations if v["count"] == n]
    values = [v["similarity"] for v in group]
    summary.append({"count": n, "variations": len(group), "mean": sum(values) / len(values), "min": min(values), "max": max(values),
                    **{side: sum(v["against"] == side for v in group) for side in ("above", "below", "tied")}})
leads = result["B"] > result["A"]
wording = {
    "note": "Written by tools/resume_experiment.py. One fictional resume in 32 wordings, scored with the model of Fig. 1.",
    "keyword": result["A"],
    "original": result["B"],
    "firstMeanBelow": next((g["count"] for g in summary if g["mean"] < result["A"]), None) if leads else None,
    "firstVariationBelow": next((g["count"] for g in summary if g["below"]), None) if leads else None,
    "summary": summary,
    "replacements": REPLACEMENTS,
    "variations": variations,
    "corpus": {key: text for key, (_, text) in DOCUMENTS.items()},
    "preprocessing": "lowercase, punctuation removed, words, scikit-learn English stop words removed, Snowball English stemmer",
    "idf": {t: math.log(len(counts) / df[t]) for t in vocabulary},
    "software": {"python": platform.python_version(), **{name: version(name) for name in ("numpy", "nltk", "scikit-learn")}},
}
Path(__file__).parents[1].joinpath("src/data/wordingExperiment.json").write_text(json.dumps(wording, indent=1, ensure_ascii=False) + "\n")

output = {
    "note": "Written by tools/resume_experiment.py. The documents are fictional and the entities are marked by hand.",
    "documents": {key: {"title": title, "text": text, "terms": sum(counts[key].values())} for key, (title, text) in DOCUMENTS.items()},
    "entities": ENTITIES,
    "texts": len(counts),
    "vocabulary": [
        {"term": t, "word": surface(t), "df": df[t], "idf": round(math.log(len(counts) / df[t]), 4),
         "weights": {key: round(float(weights[key][i]), 4) for key in counts if weights[key][i]}}
        for i, t in enumerate(vocabulary)
    ],
    "resumes": {key: {"similarity": round(result[key], 6), "angle": round(angle[key], 4), "rank": order.index(key) + 1, "shares": share(key),
                      "sharedWords": sorted({w for w in re.findall(r"[a-z]+", DOCUMENTS[key][1].lower()) if stem(w) in share(key)})} for key in RESUMES},
    "copied": {key: {k: round(v, 6) for k, v in t.items()} for key, t in twice.items()},
    "otherSettings": [
        {"stopWordsRemoved": stops, "stemming": stems, "scores": {k: round(v, 4) for k, v in scores(stops, stems).items()}}
        for stops in (True, False) for stems in (True, False)
    ],
    "software": {"python": platform.python_version(), **{name: version(name) for name in ("numpy", "nltk", "scikit-learn")}},
}
Path(__file__).parents[1].joinpath("src/data/resumeExperiment.json").write_text(json.dumps(output, indent=1, ensure_ascii=False) + "\n")

print(len(vocabulary), "terms")
for key in order:
    print(key, round(result[key], 4), round(angle[key], 2), share(key))
for row in output["otherSettings"]:
    print(row)
print(output["copied"])
for row in summary:
    print(row)
