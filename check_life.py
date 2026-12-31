"""Independent equilibrium and life checks using the exported input and result tables."""
from pathlib import Path
from csv import DictReader
from math import fsum, hypot, isclose

ROOT = Path(__file__).resolve().parent


def rows(name):
    with (ROOT / name).open(encoding="utf-8", newline="") as stream:
        return list(DictReader(stream))


def close(v, w):
    assert isclose(float(v), float(w), rel_tol=2e-10, abs_tol=1e-12), (v, w)


def check():
    data = rows("duty.csv")
    table = rows("damage.csv")
    report = rows("life.csv")
    positions = rows("positions.csv")
    assert len(data) == len(table) and len(positions) == 161 and len(report) == 2
    d = data[0]
    p = 3 if d["element"] == "ball" else 10/3
    span = float(d["span_mm"])
    gear = float(d["gear_x_mm"])
    wheel = float(d["wheel_x_mm"])
    turns = [60*float(r["rpm"])*float(r["hours"]) for r in data]
    total = fsum(turns)
    on = fsum(float(r["hours"]) for r in data if float(r["rpm"]) > 0)
    elapsed = fsum(float(r["hours"]) for r in data)

    def calculate(support, x, detailed=False):
        # Resolve by taking moments about the opposite support in each plane.
        other = span if support == "A" else 0
        location = span-other
        forces = []
        for j, r in enumerate(data):
            components = []
            for axis in "yz":
                g, w = float(r[f"gear_{axis}_N"]), float(r[f"wheel_{axis}_N"])
                reaction = ((other-gear)*g+(other-x)*w)/(location-other)
                components.append(reaction)
                if detailed:
                    close(reaction, table[j][f"{support}{axis}_N"])
            force = hypot(*components)
            forces.append(force)
            if detailed:
                close(force, table[j][support+"_N"])
                close(turns[j], table[j]["revolutions"])
        # Use a weighted power mean, then one constant-load life calculation.
        cap = 1000*float(d[f"C_{support}_kN"])
        eq = fsum(n/total*f**p for n, f in zip(turns, forces))**(1/p)
        l10 = (cap/eq)**p
        hours = 1e6*l10/(60*(total/60/on))
        damage = on/hours
        if detailed:
            summary = next(r for r in report if r["support"] == support)
            close(l10, summary["L10_million_rev"])
            close(hours, summary["running_h"])
            close(hours*elapsed/on, summary["elapsed_h"])
            close(eq, summary["equivalent_N"])
            close(damage, summary["damage"])
            arithmetic = fsum(n/total*f for n, f in zip(turns, forces))
            close(arithmetic, summary["arithmetic_N"])
            close((cap/arithmetic)**p/l10, summary["life_bias_factor"])
            target = float(d["target_running_h"])
            close(eq*(target*total/on/1e6)**(1/p), summary["required_C_N"])
            for f, n, row in zip(forces, turns, table):
                share = (f/eq)**p*n/total
                close(100*share, row[f"share_{support}_pct"])
                close(damage*share, row[f"damage_{support}"])
        return damage

    for k in "AB":
        calculate(k, wheel, True)
    for j, row in enumerate(positions):
        x = span*(j-40)/80
        close(x, row["wheel_x_mm"])
        values = [calculate(k, x) for k in "AB"]
        for k, v in zip("AB", values):
            close(v, row["damage_"+k])
        close(max(values), row["max_damage"])
        close(on/max(values), row["shorter_running_h"])
    print("Reactions, two independent power means and all 161 shaft placements agree.")


if __name__ == "__main__":
    check()
