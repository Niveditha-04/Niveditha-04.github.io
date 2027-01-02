"""
Verify the supplied PhonePe lockdown calculation.

Usage:
    python3 pulse_lockdown.py pulse-lockdown.json

No third-party packages, ML training or GPU required.
Run only if independent verification is needed.
"""

import json
import sys
from pathlib import Path
from urllib.request import urlopen

COMMIT = "1239e9fa2c930c9a985c8bc9ab7d68da23e0b71c"

ROOT = (
    "https://raw.githubusercontent.com/PhonePe/pulse/"
    f"{COMMIT}/data/aggregated/transaction/country/india"
)

NAMES = {
    "Retail": "shops",
    "P2P": "person",
    "Utility": "bills",
}

CACHE = Path("pulse-lockdown-cache")


def read_source(relative_path):
    local_path = CACHE / relative_path

    if not local_path.exists():
        url = f"{ROOT}/{relative_path}"

        with urlopen(url, timeout=30) as response:
            raw = response.read()

        data = json.loads(raw)

        local_path.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        local_path.write_bytes(raw)
        return data

    return json.loads(local_path.read_text())


def counts(folder, year, quarter):
    relative_path = (
        f"{folder}/{year}/{quarter}.json"
        if folder
        else f"{year}/{quarter}.json"
    )

    rows = read_source(relative_path)[
        "data"
    ]["transactionData"]

    observed = [row["name"] for row in rows]

    if (
        len(observed) != len(NAMES)
        or set(observed) != set(NAMES)
    ):
        raise ValueError(
            f"Unexpected categories in {relative_path}: "
            f"{observed}"
        )

    return {
        NAMES[row["name"]]: sum(
            instrument["count"]
            for instrument in row["paymentInstruments"]
        )
        for row in rows
    }


def change(before, after):
    return {
        key: round(
            100 * (after[key] / before[key] - 1),
            1,
        )
        for key in NAMES.values()
    }


def share(values):
    total = sum(values.values())

    return {
        key: round(100 * value / total, 1)
        for key, value in values.items()
    }


def main():
    if len(sys.argv) != 2:
        raise SystemExit(
            "Usage: python3 pulse_lockdown.py "
            "pulse-lockdown.json"
        )

    expected = json.loads(
        Path(sys.argv[1]).read_text()
    )

    state_ids = [
        row["state"] for row in expected["states"]
    ]

    assert len(state_ids) == 36
    assert len(set(state_ids)) == 36

    q1 = counts("", 2020, 1)
    q2 = counts("", 2020, 2)

    states = []

    for state in state_ids:
        folder = f"state/{state}"

        before = counts(folder, 2020, 1)
        after = counts(folder, 2020, 2)

        states.append({
            "state": state,
            **change(before, after),
        })

    result = {
        "national": change(q1, q2),

        "national2019": change(
            counts("", 2019, 1),
            counts("", 2019, 2),
        ),

        "total": round(
            100 * (
                sum(q2.values())
                / sum(q1.values()) - 1
            ),
            1,
        ),

        "shareQ1": share(q1),
        "shareQ2": share(q2),
        "states": states,
    }

    assert result == expected, (
        "Source calculation does not match "
        "the supplied JSON. Stop and report."
    )

    references = {
        "bills": 34,
        "person": 13,
        "shops": 18,
    }

    for key, expected_rises in references.items():
        rises = sum(
            state[key] > 0 for state in states
        )

        assert rises == expected_rises

        print(
            f"{key}: rose in {rises} of "
            f"{len(states)} states and territories"
        )

    assert result["national"] == {
        "shops": -21.6,
        "person": -9.1,
        "bills": 36.8,
    }

    assert result["national2019"] == {
        "shops": 42.9,
        "person": -4.9,
        "bills": 11.0,
    }

    assert result["total"] == -10.6
    assert result["shareQ1"]["bills"] == 9.8
    assert result["shareQ2"]["bills"] == 15.0

    falls = {
        state["state"]: state["bills"]
        for state in states
        if state["bills"] < 0
    }

    assert falls == {
        "delhi": -15.6,
        "chandigarh": -3.6,
    }

    jammu = next(
        state for state in states
        if state["state"] == "jammu-&-kashmir"
    )

    assert jammu["bills"] == 206.2
    assert jammu["person"] == 183.5
    assert jammu["shops"] == 191.3

    print(json.dumps(
        {
            key: value
            for key, value in result.items()
            if key != "states"
        },
        indent=2,
    ))

    print("All PhonePe reference tests passed.")
    print("Original JSON preserved.")


if __name__ == "__main__":
    main()
