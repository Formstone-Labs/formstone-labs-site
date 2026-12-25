"""Turns Overture Maps data for Hampden into lib/hampden-map.json.

    pip install pyarrow shapely scipy laspy lazrs
    python3 scripts/bake_map.py

Overture's buildings and streets here come from OpenStreetMap (ODbL), so the
site has to keep its "© OpenStreetMap contributors" credit. Shop names come
from Overture Places (CDLA Permissive 2.0). Addresses come from the National
Address Database, and heights, hills, porches and trees from the USGS laser
survey; both are public domain. See lidar.py and facades.py.

Units in the output are decimetres from the middle of the 700 block of W 34th
Street: +x is east, +z is south.
"""
import base64, json, math, os, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import shapely
from shapely import STRtree
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box, shape
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

from records import download_records, look_up
from corrections import CLOSED, CROSS, DOORS, EAVES, FLOORS, GONE, LANDMARKS, LIKE, LOWER, PITCHED, PORCH, SHOPS, SHUT, STRAIGHT, about
from facades import recorded
from lidar import Survey, download as download_lidar

RELEASE = os.environ.get("OVERTURE_RELEASE", "2026-12-16.0")
CACHE = os.environ.get("MAP_CACHE", "/tmp/overture-hampden")
OUT = os.path.join(os.path.dirname(__file__), "..", "lib", "hampden-map.json")
BBOX = (-76.6460, 39.3215, -76.6200, 39.3385)
ORIGIN = (-76.6460, 39.3385)
KX, KZ = 111320 * math.cos(math.radians(39.33)), 111132
CENTER = (1503.0, 1090.3)
INNER = box(900, 600, 1690, 1300)  # Falls Rd to Beech Ave, 37th to 33rd
OUTER = INNER.buffer(130, join_style="mitre")


def download(theme, kind):
    path = os.path.join(CACHE, f"{kind}.json")
    if os.path.exists(path):
        return json.load(open(path))
    import pyarrow.compute as pc, pyarrow.fs as fs, pyarrow.parquet as pq

    s3 = fs.S3FileSystem(anonymous=True, region="us-west-2", proxy_options=os.environ.get("HTTPS_PROXY"))
    root = f"overturemaps-us-west-2/release/{RELEASE}/theme={theme}/type={kind}"

    def groups(file):
        md = pq.ParquetFile(s3.open_input_file(file)).metadata
        ix = {md.schema.column(i).path: i for i in range(md.num_columns)}
        cols = [ix["bbox." + k] for k in ("xmin", "xmax", "ymin", "ymax")]
        hit = []
        for g in range(md.num_row_groups):
            a, b, c, d = (md.row_group(g).column(i).statistics for i in cols)
            if a.min <= BBOX[2] and b.max >= BBOX[0] and c.min <= BBOX[3] and d.max >= BBOX[1]:
                hit.append(g)
        return file, hit

    rows = []
    files = [f.path for f in s3.get_file_info(fs.FileSelector(root))]
    for file, hit in ThreadPoolExecutor(24).map(groups, files):
        for g in hit:
            t = pq.ParquetFile(s3.open_input_file(file)).read_row_group(g)
            b = t.column("bbox").combine_chunks()
            m = pc.and_(
                pc.and_(pc.less(b.field("xmin"), BBOX[2]), pc.greater(b.field("xmax"), BBOX[0])),
                pc.and_(pc.less(b.field("ymin"), BBOX[3]), pc.greater(b.field("ymax"), BBOX[1])),
            )
            for r in t.filter(m).to_pylist():
                r["geometry"] = json.loads(shapely.to_geojson(shapely.from_wkb(r["geometry"])))
                rows.append(r)
    os.makedirs(CACHE, exist_ok=True)
    json.dump(rows, open(path, "w"), default=str)
    return rows


def project(geom):
    return shapely.transform(
        shape(geom),
        lambda c: __import__("numpy").column_stack(((c[:, 0] - ORIGIN[0]) * KX, (ORIGIN[1] - c[:, 1]) * KZ)),
    )


name = lambda r: (r["names"] or {}).get("primary")
dm = lambda x, z: [round((x - CENTER[0]) * 10), round((z - CENTER[1]) * 10)]
flat = lambda coords: [v for x, z in coords for v in dm(x, z)]

# ---- Streets -------------------------------------------------------------
HALF = {"secondary": 6.2, "tertiary": 5.6, "primary": 6.2, "residential": 4.4, "unclassified": 4.2, "motorway": 6, "service": 1.7}
WIDTH = {"West 36th Street": 6.2, "West 34th Street": 5.0, "Roland Avenue": 7.0, "Falls Road": 6.0, "West 37th Street": 5.0}
streets, alleys = [], []
for r in download("transportation", "segment"):
    g = project(r["geometry"])
    if r["class"] not in HALF or g.geom_type != "LineString" or not g.intersects(OUTER):
        continue
    n = name(r)
    # Parking aisles and unnamed service roads are alleys.
    kind = "service" if r["class"] == "service" or not n else r["class"]
    (alleys if kind == "service" else streets).append((g, n, WIDTH.get(n, HALF[kind])))


def without_bows(ring):
    """Many rows have rounded bays, the full height of the house. Takes them off, and says where they were."""
    pts = [tuple(q[:2]) for q in ring.coords][:-1]
    bows = []
    again = True
    while again:
        again = False
        n = len(pts)
        for i in range(n):
            for m in range(min(11, n - 3), 2, -1):
                run = [pts[(i + k) % n] for k in range(m + 1)]
                (ax, az), (bx, bz) = run[0], run[-1]
                w = math.dist(run[0], run[-1])
                if not 1.7 < w < 6.5:
                    continue
                nx, nz = (bz - az) / w, -(bx - ax) / w
                out = [(x - ax) * nx + (z - az) * nz for x, z in run[1:-1]]
                along = [((x - ax) * (bx - ax) + (z - az) * (bz - az)) / w for x, z in run]
                if min(out) < 0.1 or not 0.28 < max(out) < 1.5 or any(b <= a for a, b in zip(along, along[1:])):
                    continue
                turns = [math.atan2(q[1] - p[1], q[0] - p[0]) for p, q in zip(run, run[1:])]
                bends = [(b - a + math.pi) % (2 * math.pi) - math.pi for a, b in zip(turns, turns[1:])]
                if any(b < 0.02 for b in bends) or max(bends) > 0.95:
                    continue
                bows.append(((ax + bx) / 2, (az + bz) / 2, nx, nz, w, max(out)))
                gone = {(i + k) % n for k in range(1, m)}
                pts = [p for k, p in enumerate(pts) if k not in gone]
                again = True
                break
            if again:
                break
    return Polygon(pts), bows


buildings, bowed = [], []
for r in download("buildings", "building"):
    g = project(r["geometry"])
    if g.geom_type == "MultiPolygon":
        g = max(g.geoms, key=lambda p: p.area)
    if g.area < 6 or not g.centroid.within(OUTER):
        continue
    s, bows = without_bows(orient(Polygon(g.exterior), 1).exterior)
    s = orient(s.simplify(0.35), 1)
    s = Polygon([q for q in s.exterior.coords[:-1] if all(math.hypot(q[0] - CENTER[0] - x, q[1] - CENTER[1] - z) > 0.12 for x, z in STRAIGHT)])
    if s.is_valid and s.area > 5:
        buildings.append((s, r))
        bowed.append(bows)
doors = [(project(r["geometry"]), (r["street"], r["number"])) for r in download("addresses", "address") if r["street"] and r["number"]]
doors += [(Point(x + CENTER[0], z + CENTER[1]), (street, number)) for street, number, x, z in DOORS]
gone = {i for q, a in doors if a in GONE for i, (p, _) in enumerate(buildings) if p.contains(q)}
cleared = unary_union([buildings[i][0].buffer(0.6, join_style="mitre") for i in gone])
bowed = [b for i, b in enumerate(bowed) if i not in gone]
buildings = [b for i, b in enumerate(buildings) if i not in gone]
polys = [b for b, _ in buildings]
tree = STRtree(polys)
solid = unary_union([p.buffer(0.05) for p in polys])

road = unary_union([g.buffer(w, cap_style="round") for g, _, w in streets]).intersection(OUTER)
road = road.difference(solid.buffer(1.2)).buffer(-1.5).buffer(1.5)
walk = road.buffer(3.0).difference(road).difference(solid)
alley = unary_union([g.buffer(w, cap_style="flat") for g, _, w in alleys]).intersection(OUTER)
alley = unary_union([alley, cleared])  # houses that became a parking lot
alley = alley.difference(road).difference(solid)
curb_cut = alley.buffer(0.4)
walls = solid.buffer(0.5)
for area in (road, walk, curb_cut, walls):
    shapely.prepare(area)

# ---- The laser survey, and who lives where ---------------------------------
MARGIN = 158
GROUND = INNER.buffer(MARGIN, join_style="mitre").bounds
points = download_lidar(
    os.path.join(CACHE, "lidar.npy"),
    (ORIGIN[0] + (GROUND[0] - 2) / KX, ORIGIN[1] - (GROUND[3] + 2) / KZ, ORIGIN[0] + (GROUND[2] + 2) / KX, ORIGIN[1] - (GROUND[1] - 2) / KZ),
    lambda lon, lat: ((lon - ORIGIN[0]) * KX, (ORIGIN[1] - lat) * KZ),
)
survey = Survey(points, GROUND, solid, unary_union([road, walk, alley]))
records = download_records(os.path.join(CACHE, "records.json"), BBOX[0], BBOX[1], BBOX[2], BBOX[3])
addresses = {}
for q, a in doors:
    i = tree.nearest(q)
    if polys[i].distance(q) < 3 and a not in GONE:
        addresses.setdefault(int(i), []).append(a)

# ---- Buildings -----------------------------------------------------------
lines = STRtree([g for g, _, _ in streets])
# Some homes are on what the map calls an alley.
lanes = [a for a in alleys if a[1]]
ways = streets + lanes
all_ways = STRtree([g for g, _, _ in ways])


def street_ahead(x, z, nx, nz, homes):
    """Distance and name of the first street met walking out of a wall, if no building is in the way."""
    ray = LineString([(x + nx * 0.4, z + nz * 0.4), (x + nx * 34, z + nz * 34)])
    best = None
    for i in all_ways.query(ray):
        if i >= len(streets) and ways[i][1] not in homes:
            continue
        p = ray.intersection(ways[i][0])
        if not p.is_empty:
            d = p.distance(Point(x, z))
            if best is None or d < best[0]:
                best = (d, ways[i][1])
    if best:
        sight = LineString([(x + nx * 0.6, z + nz * 0.6), (x + nx * best[0], z + nz * best[0])])
        if any(polys[i].intersects(sight) for i in tree.query(sight)):
            return None
    return best


out_buildings, lots = [], {"north": [], "south": []}
fronts = {}
for index, (p, r) in enumerate(buildings):
    c = p.centroid
    homes = {street for street, _ in addresses.get(index, [])}
    # Both sides of the streets at the edge.
    inner = INNER.contains(c) or bool(homes & {"Falls Road", "Beech Avenue"}) and INNER.buffer(32).contains(c)
    ring = list(p.exterior.coords)[:-1]
    n = len(ring)
    edges, faces = [], []
    widest = 0
    for i in range(n):
        (x0, z0), (x1, z1) = ring[i], ring[(i + 1) % n]
        w = math.hypot(x1 - x0, z1 - z0)
        nx, nz = (z1 - z0) / w, -(x1 - x0) / w
        mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
        probe = Point(mx + nx * 0.7, mz + nz * 0.7)
        if any(j != index and polys[j].contains(probe) for j in tree.query(probe)):
            edges.append(0)  # party wall
            continue
        edges.append(1)
        if inner and w > 1.5:
            s = street_ahead(mx, mz, nx, nz, homes)
            if s:
                on_avenue = s[1] == "West 36th Street" and s[0] < 22
                on_34th = s[1] == "West 34th Street" and s[0] < 16 and -62 < c.x - CENTER[0] < 62
                home = s[1] in homes
                faces.append(((s[0] - (40 if on_avenue or on_34th else 0) - (80 if home else 0)) - min(w, 9) * 0.6 + (0 if w > 2.4 else 30), i, s))
    front = None
    if inner and homes and not faces:
        # Nobody can see a wall from the street: take the widest one on the street's side.
        far_off, line, street = min(((g.distance(c), g, name) for g, name, _ in ways if name in homes), key=lambda q: q[0], default=(0, None, None))
        for i in range(n) if line is not None else ():
            (x0, z0), (x1, z1) = ring[i], ring[(i + 1) % n]
            w = math.hypot(x1 - x0, z1 - z0)
            middle = Point((x0 + x1) / 2, (z0 + z1) / 2)
            q = line.interpolate(line.project(middle))
            d = middle.distance(q)
            if edges[i] and w > 1.8 and d and ((q.x - middle.x) * (z1 - z0) - (q.y - middle.y) * (x1 - x0)) / w / d > 0.6:
                faces.append((-w, i, (d, street)))
    cross = about(CROSS, addresses.get(index, []))
    if faces:
        faces.sort()
        if cross:
            x, z = cross["front"][0] + CENTER[0], cross["front"][1] + CENTER[1]
            middle = lambda i: math.hypot((ring[i][0] + ring[(i + 1) % n][0]) / 2 - x, (ring[i][1] + ring[(i + 1) % n][1]) / 2 - z)
            faces.sort(key=lambda q: middle(q[1]))
        _, front, s = faces[0]
        for _, i, _ in faces:
            edges[i] = 3
        edges[front] = 2
        fronts[index] = (front, s)
    floors = r["num_floors"]
    small = p.area < 42 and not (homes and p.area > 24)
    known = about(LANDMARKS, addresses.get(index, [])) or {}
    if not floors:
        floors = 1 if small else 2 if r["class"] in ("house", "semidetached_house", "terrace", "detached", None) else 2 + (index % 3 == 0)
    kind = "church" if r["class"] == "church" else "shed" if small or r["class"] in ("garage", "shed", "garages") else "house"
    if p.area > 420 and kind == "house":
        kind = "hall"
    if known:
        kind = known.get("k", "house")
    b = {"p": flat(ring), "e": "".join(map(str, edges)), "f": int(floors)}
    if kind != "house":
        b["k"] = kind
    if front is not None:
        half = next((w for _, n, w in ways if n == fronts[index][1][1]), 4.4)
        b["y"] = max(0, round((fronts[index][1][0] - half - 3) * 10))  # front yard
    if not inner:
        b["far"] = 1
    if front is not None and inner and kind == "house":
        (x0, z0), (x1, z1) = ring[front], ring[(front + 1) % n]
        mx, mz, s = (x0 + x1) / 2 - CENTER[0], (z0 + z1) / 2 - CENTER[1], fronts[index][1]
        if s[1] == "West 34th Street" and abs(mz) < 15 and -59 < mx < 46:
            lots["north" if mz < 0 else "south"].append((mx, len(out_buildings)))
    out_buildings.append(b)
for side in lots:
    lots[side] = [i for _, i in sorted(lots[side])]

# ---- The shape of every building -------------------------------------------
def edge(ring, i):
    (x0, z0), (x1, z1) = ring[i], ring[(i + 1) % len(ring)]
    w = math.dist((x0, z0), (x1, z1))
    return (x0 + x1) / 2, (z0 + z1) / 2, (z1 - z0) / w, -(x1 - x0) / w, w


def main_edge(index):
    """The front, or the longest wall if nobody can see one."""
    ring = list(polys[index].exterior.coords)[:-1]
    if index in fronts:
        return ring, fronts[index][0]
    return ring, max(range(len(ring)), key=lambda i: edge(ring, i)[4])


def tidy(got, kind, area):
    """What a house is not: a porch roof with a house behind it, or a tower of branches."""
    steps = got.get("steps") or []
    if kind == "church" or area > 260 or not steps:
        return
    if len(steps) > 1 and steps[0]["kind"] == "flat" and steps[0]["to"] < 4.3 and 2.4 < steps[0]["h0"] < 5.4 and steps[1]["h0"] > steps[0]["h0"] + 1.8:
        got["porch"] = [steps[0]["to"], min(steps[0]["h0"], 4.4)]
        got["steps"] = steps = steps[1:]
        steps[0]["from"] = got["porch"][0]
    main = max(steps[0]["h0"], steps[0]["h1"])
    if main > 5:
        for q in steps[1:]:
            # Roofs are smooth; crowns are not, or stand far above the house.
            if max(q["h0"], q["h1"]) > main + (1.5 if q["rough"] > 0.42 else 6):
                q.update(kind="flat", h0=steps[0]["h0"], h1=steps[0]["h0"])


measured = []
for index, p in enumerate(polys):
    ring, i = main_edge(index)
    at = addresses.get(index, [])
    measured.append(survey.measure(p, edge(ring, i), out_buildings[index].get("k") == "church", about(PITCHED, at), about(LOWER, at)))
    if out_buildings[index].get("k") == "shed":
        for q in measured[-1].get("steps", []):  # a taller shed is a tree
            q["h0"], q["h1"] = min(q["h0"], 4.2), min(q["h1"], 4.2)
    tidy(measured[-1], out_buildings[index].get("k"), p.area)
    if about(EAVES, at):
        measured[-1]["steps"] = [{"from": a, "to": b, "kind": "flat", "h0": h, "h1": h} for a, b, h in about(EAVES, at)]
        measured[-1].pop("porch", None)
    if about(CROSS, at):
        measured[-1]["steps"] = [{"from": 0, "to": 99, "kind": "cross", "h0": 9.5, "h1": about(CROSS, at)["ridge"], **about(CROSS, at)}]
        measured[-1]["tower"] = about(CROSS, at)["tower"]
        measured[-1].pop("porch", None)
    if about(PORCH, at):
        measured[-1]["porch"] = list(about(PORCH, at))
        measured[-1]["steps"][0]["from"] = measured[-1]["porch"][0]

for index in range(len(polys)):
    twin = about(LIKE, addresses.get(index, []))
    if twin:
        other = next(measured[i] for i, found in addresses.items() if twin in found)
        measured[index]["porch"] = list(other["porch"])
        measured[index]["steps"][0]["from"] = other["porch"][0]

# Houses built as one row were built to one line; the survey wobbles by a hand.
party = {i: set() for i in range(len(polys))}
for i, p in enumerate(polys):
    for j in tree.query(p, "dwithin", 0.25):
        if j != i and i in fronts and j in fronts and p.buffer(0.25).intersection(polys[j]).area > 1.2:
            a, b = (edge(*main_edge(k)) for k in (i, j))
            if a[2] * b[2] + a[3] * b[3] > 0.97:
                party[i].add(int(j))
rows, seen = [], set()
for i in fronts:
    if i in seen:
        continue
    row, todo = [], [i]
    seen.add(i)
    while todo:
        k = todo.pop()
        row.append(k)
        for j in party[k] - seen:
            seen.add(j)
            todo.append(j)
    rows.append(row)


def settle(values, tolerance):
    """Snaps neighbouring numbers that are nearly the same to their average."""
    order = sorted(values, key=values.get)
    group, out = [], {}
    for k in order + [None]:
        if group and (k is None or values[k] - values[group[-1]] > tolerance / 2 or values[k] - values[group[0]] > tolerance):
            middle = sum(values[g] for g in group) / len(group)
            out.update((g, middle) for g in group)
            group = []
        if k is not None:
            group.append(k)
    return out


for row in rows:
    # Heights are kept from the ground at each door, so move both together.
    where = {k: polys[k].centroid for k in row}
    level_with = {
        k: float(np.median([measured[j]["base"] for j in sorted(row, key=lambda j: where[j].distance(where[k]))[:7]])) for k in row
    }
    for k, v in level_with.items():
        shift = measured[k]["base"] - v
        measured[k]["base"] = v
        for q in measured[k].get("steps", []):
            q["h0"] += shift
            q["h1"] += shift
        if measured[k].get("porch") and measured[k]["porch"][1]:
            measured[k]["porch"][1] += shift
    steps = {k: measured[k]["steps"][0] for k in row if measured[k].get("steps")}
    if len(row) > 3:
        usual = float(np.median([s["h0"] for s in steps.values()]))
        for k, s in steps.items():
            if s["kind"] == "flat" and s["h0"] > usual + 1.8 and s.get("rough", 0) > 0.42 and not about(LANDMARKS, addresses.get(k, [])) and not about(EAVES, addresses.get(k, [])):
                s["h0"] = s["h1"] = usual
                for q in measured[k]["steps"][1:]:
                    q["h0"], q["h1"] = min(q["h0"], usual), min(q["h1"], usual)
    level_tops = {k: s for k, s in steps.items() if s["kind"] == "flat"}
    for key in ("h0", "h1"):
        for k, v in settle({k: s[key] + measured[k]["base"] for k, s in level_tops.items()}, 0.4).items():
            level_tops[k][key] = v - measured[k]["base"]
    porches = {k: measured[k]["porch"] for k in row if measured[k].get("porch")}
    if len(porches) > 2:
        usual = float(np.median([q[1] for q in porches.values() if q[1]] or [0]))
        for q in porches.values():
            if q[1] and abs(q[1] - usual) > 0.9:
                q[1] = usual
    for n, tolerance in ((0, 0.7), (1, 0.4), (2, 0.9)):
        for k, v in settle({k: q[n] + (measured[k]["base"] if n == 1 else 0) for k, q in porches.items() if n < len(q) and (q[n] or n == 2)}, tolerance).items():
            porches[k][n] = v - (measured[k]["base"] if n == 1 else 0)
    for k in row:
        if k in porches and k in steps:
            steps[k]["from"] = porches[k][0]

# Slice each footprint where the roof changes, so every slice has a flat top.
slices, owner = [], []
for index, p in enumerate(polys):
    got = measured[index]
    ring, i = main_edge(index)
    fx, fz, nx, nz, w = edge(ring, i)
    steps = got.get("steps")
    if not steps:
        r = buildings[index][1]
        tall = r["height"] or (2.7 if p.area < 42 else 7.2)
        steps = [{"from": 0, "to": 99, "kind": "flat", "h0": tall, "h1": tall}]
        got["steps"] = steps
    band = lambda a, b, l=-70, r=70: Polygon([(fx + nz * u - nx * v, fz - nx * u - nz * v) for u, v in ((l, a), (r, a), (r, b), (l, b))])
    first = len(slices)
    for n, s in enumerate(steps):
        a, b = s["from"] if n or s["from"] else -5, s["to"] if n + 1 < len(steps) else 99
        length = max(1.0, s["to"] - s["from"])
        if s["kind"] == "flat":
            slope = max(-0.18, min(0.18, (s["h1"] - s["h0"]) / length))
            cuts = [(band(a, b), lambda u, v, s=s, k=slope: s["h0"] + k * (v - s["from"]))]
        elif s["kind"] == "front":
            k = (s["h1"] - s["h0"]) / (w / 2)
            top = lambda u, v, s=s, k=k: s["h1"] - k * abs(u)
            cuts = [(band(a, b, -70, 0), top), (band(a, b, 0, 70), top)]
        elif s["kind"] == "cross":
            # Two gables through each other: eight planes, cut where they meet.
            c = s["back"]
            place = lambda pts: Polygon([(fx + nz * u - nx * v, fz - nx * u - nz * v) for u, v in pts])
            top = lambda u, v, s=s, c=c: s["ridge"] - s["slope"] * min(abs(u), abs(v - c))
            nave = Polygon([(-s["half"], -5), (s["half"], -5), (s["half"], 70), (-s["half"], 70)])
            cuts = []
            for q in range(8):
                a0, a1 = q * math.pi / 4, (q + 1) * math.pi / 4
                wedge = Polygon([(0, c), (99 * math.cos(a0), c + 99 * math.sin(a0)), (99 * math.cos(a1), c + 99 * math.sin(a1))]).intersection(nave)
                cuts.append((place(wedge.exterior.coords[:-1]), top))
            for a, b in ((-70, -s["half"]), (s["half"], 70)):
                cuts.append((place([(a, -5), (b, -5), (b, 70), (a, 70)]), lambda u, v, s=s: s["hall"]))
        else:
            k = (s["h1"] - s["h0"]) / max(1, s["ridge"] - s["from"])
            top = lambda u, v, s=s, k=k: s["h1"] - k * abs(v - s["ridge"])
            cuts = [(band(a, s["ridge"]), top), (band(s["ridge"], b), top)]
        for cut, top in cuts:
            piece = p.intersection(cut)
            for g in getattr(piece, "geoms", [piece]):
                if g.geom_type != "Polygon" or g.area < 1.5:
                    continue
                g = orient(Polygon(g.exterior).simplify(0.05), 1)
                height = lambda x, z, top=top, f=(fx, fz, nx, nz), base=got["base"]: base + max(1.6, top((x - f[0]) * f[3] - (z - f[1]) * f[2], -((x - f[0]) * f[2] + (z - f[1]) * f[3])))
                slices.append((g, height))
                owner.append(index)
    mine = slices[first:]

    def roof(x, z):
        q = Point(x, z)
        return next((h(x, z) for g, h in mine if g.distance(q) < 0.1), 0)

    if p.area > 45 and out_buildings[index].get("k") != "church" and not about(EAVES, addresses.get(index, [])) and survey.misfit(p, roof) > 0.3:
        pieces = [(orient(Polygon(g.exterior).simplify(0.05), 1), y) for piece, y in survey.mosaic(p, edge(ring, i)) for g in getattr(piece, "geoms", [piece]) if g.geom_type == "Polygon" and g.area > 3]
        if sum(g.area for g, _ in pieces) > p.area * 0.85 and "porch" not in got:
            del slices[first:], owner[first:]
            limit = got["base"] + max(got["steps"][0]["h0"], got["steps"][0]["h1"]) + (1.5 if p.area < 420 and got["steps"][0]["h0"] > 5 else 99)
            # The front wall is one height all the way across.
            face = p.intersection(band(-5, 2.5))
            pieces = [(orient(Polygon(q.exterior), 1), y) for g, y in pieces for rest in [g.difference(face)] for q in getattr(rest, "geoms", [rest]) if q.geom_type == "Polygon" and q.area > 0.5]
            pieces += [(orient(Polygon(q.exterior), 1), got["base"] + got["steps"][0]["h0"]) for q in getattr(face, "geoms", [face]) if q.geom_type == "Polygon" and q.area > 0.5]
            for g, y in pieces:
                y = y if y < limit else limit - 1.5
                slices.append((g, lambda x, z, y=max(y, got["base"] + 2): y))
                owner.append(index)
near = STRtree([g for g, _ in slices])
cm = lambda v: round(v * 100)
parts = [[] for _ in polys]
for n, (g, height) in enumerate(slices):
    base = measured[owner[n]]["base"]
    ring = list(g.exterior.coords)[:-1]
    tops, feet = [cm(height(x, z) - base) for x, z in ring], []
    for i in range(len(ring)):
        mx, mz, nx, nz, w = edge(ring, i)
        (x0, z0), (x1, z1) = ring[i], ring[(i + 1) % len(ring)]
        low = None
        for t in (0.15, 0.5, 0.85):
            q = Point(x0 + (x1 - x0) * t + nx * 0.35, z0 + (z1 - z0) * t + nz * 0.35)
            other = [slices[j][1](q.x, q.y) for j in near.query(q, "within") if j != n]
            h = max(other) - base if other else -99
            low = h if low is None else min(low, h)
        mine = (tops[i] + tops[(i + 1) % len(ring)]) / 200
        # -1 stands on the ground, -2 is hidden by something as tall.
        feet.append(-1 if low == -99 else -2 if low > mine - 0.12 else cm(low - 0.1))
    parts[owner[n]].append([flat(ring), tops, feet])

row_of = {k: n for n, row in enumerate(rows) for k in row}
for index, b in enumerate(out_buildings):
    got = measured[index]
    s = got["steps"][0]
    b["g"] = cm(got["base"])
    b["h"] = cm(s["h0"])
    b["a"] = parts[index]
    if s["kind"] != "flat":
        b["t"] = [2 if s["kind"] == "side" else 1, cm(s["h1"])]
    if got.get("porch"):
        b["o"] = [cm(v) for v in got["porch"]]
    tall = s["h1"] if s["kind"] == "front" else s["h0"]
    # Where the map gives the number of floors, two never pass 9.5 m and three never fall short of it.
    told = buildings[index][1]["num_floors"]
    b["f"] = int(told) if told and 2.5 < tall / told < 5 else sum(tall > v for v in (0, 5.6, 9.55, 12.9, 16, 19.5))
    at = addresses.get(index, [])
    known = about(LANDMARKS, at) or {}
    held = next((r for r in (look_up(records, *a) for a in at) if any(r)), (None, None))
    if held[1] and 2.4 < tall / held[1] < 5.3:
        b["f"] = held[1]
    if held[0]:
        b["m"] = held[0]
    b["f"] = known.get("f") or about(FLOORS, at) or b["f"]
    b.update({k: v for k, v in known.items() if k in "vn"})
    if "tower" in got and known.get("v") == "tower":
        b["w"] = [cm(v) for v in got["tower"]]
    if index in fronts:
        ring, i = main_edge(index)
        fx, fz, nx, nz, w = edge(ring, i)
        for x, z, mx, mz, wide, deep in bowed[index]:
            if mx * nx + mz * nz > 0.94 and abs((x - fx) * nx + (z - fz) * nz) < 1.2:
                b["b"] = [cm((x - fx) * nz - (z - fz) * nx), cm(wide), cm(deep)]
    if index in row_of and len(rows[row_of[index]]) > 1:
        b["r"] = row_of[index]
    for a in addresses.get(index, []):
        known = recorded(*a)
        if known:
            b["m"] = known[0]
            if known[1]:
                b.setdefault("b", 1)
    if about(LANDMARKS, at) and "m" in about(LANDMARKS, at):
        b["m"] = about(LANDMARKS, at)["m"]
json.dump(
    [{"id": i, "address": addresses.get(i), "faces": fronts[i][1][1] if i in fronts else None, **{k: v for k, v in got.items()}} for i, got in enumerate(measured)],
    open(os.path.join(CACHE, "measured.json"), "w"), default=float,
)

# ---- Shops on the Avenue ---------------------------------------------------
PUBLIC = {
    "restaurant": "Restaurant", "bar": "Bar", "cafe": "Café", "coffee_shop": "Coffee shop", "casual_eatery": "Food and sweets",
    "fashion_and_apparel_store": "Clothing and jewelry", "second_hand_store": "Vintage and antiques", "flowers_and_gifts_store": "Gifts",
    "books_music_and_video_store": "Books and music", "hardware_home_and_garden_store": "Home goods", "art_gallery": "Gallery",
    "personal_or_beauty_service": "Salon", "sporting_goods_store": "Skate shop", "specialty_school": "Cooking school",
    "personal_care_and_beauty_store": "Beauty shop", "pharmacy_and_drug_store": "Pharmacy", "food_and_beverage_store": "Food and drink",
    "convenience_store": "Convenience store", "non_alcoholic_beverage_venue": "Tea shop",
}
FIRST = {"The Charmery Hampden", "Golden West Cafe", "The Food Market", "Ma Petite Shoe"}
FOOD = {"restaurant", "bar", "cafe", "coffee_shop", "casual_eatery", "convenience_store", "food_and_beverage_store", "books_music_and_video_store", "flowers_and_gifts_store", "second_hand_store", "art_gallery"}
SHORT = {"W": "West", "St": "Street", "Ave": "Avenue", "Rd": "Road"}
at_door = {}
for i, found in addresses.items():
    for a in found:
        at_door.setdefault((a[0], a[1].split(" ")[0]), i)
abbreviate = lambda street: " ".join({v: k for k, v in SHORT.items()}.get(w, w) for w in street.split())
can_sell = lambda i: i in fronts and polys[i].area > 42 and out_buildings[i].get("k") != "church"
claims = {}
for r in download("places", "place"):
    g = project(r["geometry"])
    kind = PUBLIC.get(r.get("basic_category"))
    words = ((r["addresses"] or [{}])[0].get("freeform") or "").replace("#", " ").split()
    label = name(r)
    if not kind or r.get("operating_status") != "open" or r["confidence"] < 0.9 or len(words) < 3 or not INNER.buffer(12).contains(g) or label in CLOSED:
        continue
    if any(k in label for k in ("LLC", "Llc", "Corporation", "Kitsos", "Lost & Found", "Corridor Inc", "Cafe Hon")) or len(label) > 34:
        continue
    street = " ".join(SHORT.get(w, w) for w in words[1 : 4 if words[1] in ("W", "West") else 3])
    avenue = street == "West 36th Street"
    if not avenue and r["basic_category"] not in FOOD:
        continue
    # The number on the door first; the pin on the map only if there is no such door.
    i = at_door.get((street, words[0]))
    if i is None or not can_sell(i):
        near = [(polys[j].distance(g), int(j)) for j in tree.query(g.buffer(9)) if can_sell(j) and fronts[j][1][1] == street]
        if not near or min(near)[0] > 8:
            continue
        i = min(near)[1]
    claims.setdefault(i, []).append((-r["confidence"] - (label in FIRST), label, kind, f"{words[0]} {abbreviate(street)}"))
for i in fronts:
    ruled = [(a, SHOPS[(a[0], a[1].split(" ")[0])]) for a in addresses.get(i, []) if (a[0], a[1].split(" ")[0]) in SHOPS]
    if ruled and out_buildings[i].get("k") != "church":
        claims[i] = [(-9 + n / 10, label, kind, f"{a[1].split(' ')[0]} {abbreviate(a[0])}") for n, (a, shops) in enumerate(ruled) for label, kind in shops] + (
            claims.get(i, []) if len(addresses[i]) > len(ruled) and polys[i].area > 300 else []
        )
taken_names = {}
for i, found in claims.items():
    front, _ = fronts[i]
    ring = list(polys[i].exterior.coords)
    w = math.dist(ring[front], ring[front + 1])
    seen, shops = set(), []
    for rank, label, kind, address in sorted(found):
        if label.split()[0] not in seen and len(shops) < max(1, int(w // 5.2)) and (rank < -5 or (label, address) not in taken_names):
            seen.add(label.split()[0])
            taken_names[label, address] = i
            shops.append([label, kind, address])
    if shops or fronts[i][1][1] == "West 36th Street":
        out_buildings[i]["s"] = shops
        if any(s[0] in SHUT for s in shops):
            out_buildings[i]["q"] = 1
# Everything else facing the Avenue still has a shopfront.
for i, (front, s) in fronts.items():
    if s[1] == "West 36th Street" and s[0] < 20 and -575 < polys[i].centroid.x - CENTER[0] < -60 and out_buildings[i].get("k") != "church" and "v" not in out_buildings[i] and polys[i].area > 42:
        out_buildings[i].setdefault("s", [])
for b in out_buildings:
    if "s" in b and b["f"] == 2 and b.get("h", 0) > 930:
        b["f"] = 3
    if "s" in b and b.get("k") == "hall" and "v" not in b:
        del b["k"]

# ---- Named places worth labelling -------------------------------------------
KEEP = {
    "Hampden Hall", "Saint Luke's Evangelical Lutheran Church", "Grace Hampden Methodist Church", "Hampden United Methodist Church",
    "Hampden Branch Enoch Pratt Free Library", "Hampden Elementary/Middle School", "Royal Farms", "The Wine Source", "Hampden Family Center",
}
for i, (p, r) in enumerate(buildings):
    if name(r) in KEEP and INNER.contains(p.centroid) and "n" not in out_buildings[i]:
        out_buildings[i]["n"] = name(r)

# ---- Street furniture ------------------------------------------------------
lamps, poles, cars, trees, taken = [], [], [], [], []
junctions = []
for i, (a, na, _) in enumerate(streets):
    for b, nb, _ in streets[i + 1:]:
        if na != nb and a.intersects(b):
            q = a.intersection(b)
            junctions += [g for g in getattr(q, "geoms", [q]) if g.geom_type == "Point"]
corners = STRtree(junctions)
near_corner = lambda pt, d: len(corners.query(pt, "dwithin", d)) > 0
crossings = {}
merged = {}
for g, n, w in streets:
    merged.setdefault((n, w), []).append(g)
for (n, w), parts in merged.items():
    line = shapely.line_merge(unary_union(parts))
    for g in getattr(line, "geoms", [line]):
        along = 9.0
        while along < g.length:
            p, q = g.interpolate(along), g.interpolate(min(along + 0.5, g.length))
            d = math.dist((p.x, p.y), (q.x, q.y)) or 1
            tx, tz = (q.x - p.x) / d, (q.y - p.y) / d
            angle = round(math.degrees(math.atan2(tx, tz)))
            step = int(along // 6.4)
            if INNER.contains(p) and not near_corner(p, 11):
                for s in (-1, 1):
                    at = lambda o: Point(p.x - tz * o * s, p.y + tx * o * s)
                    lit_block = n == "West 34th Street" and abs(p.x - CENTER[0]) < 58
                    c = at(w - 1.15)
                    if not lit_block and road.contains(c.buffer(1)) and not curb_cut.intersects(c.buffer(3.2)) and hash((round(p.x), s * 7, round(p.y))) % 100 < 46:
                        if all(c.distance(t) > 6 for t in taken[-40:]):
                            cars.append(dm(c.x, c.y) + [angle + (180 if s < 0 else 0)])
                            taken.append(c)
                    post = at(w + 0.55)
                    if not curb_cut.contains(post) and not walls.contains(post) and walk.contains(post):
                        if step % 5 == (0 if s > 0 else 2):
                            lamps.append(dm(post.x, post.y) + [round(math.degrees(math.atan2(-tz * -s, tx * -s)))])
                        elif step % 5 == 4 and s < 0 and n != "West 36th Street" and not lit_block:
                            poles.append(dm(post.x, post.y) + [angle])
            along += 6.4

inside = box(*INNER.buffer(70).bounds)
trees = [dm(x, z) + [round(h * 10), round(r * 10)] for x, z, h, r in survey.trees(solid.buffer(0.9), lambda x, z: inside.contains(Point(x, z)) and not road.contains(Point(x, z)))]

# Crosswalks: one across every arm of every junction.
for j in junctions:
    if not INNER.contains(j):
        continue
    for i in lines.query(j.buffer(1)):
        g, n, w = streets[i]
        if g.distance(j) > 1 or g.length < 14:
            continue
        at = g.project(j)
        across = max(streets[k][2] for k in lines.query(j.buffer(1)) if streets[k][1] != n) if any(streets[k][1] != n for k in lines.query(j.buffer(1))) else None
        if not across:
            continue
        for s in (-1, 1):
            t = at + s * (across + 1.9)
            if 1 < t < g.length - 1:
                p, q = g.interpolate(t), g.interpolate(t + 0.4)
                a = round(math.degrees(math.atan2(q.x - p.x, q.y - p.y)))
                crossings[(round(p.x / 3), round(p.y / 3))] = dm(p.x, p.y) + [a, round(w * 10)]

# Where streets leave the box, the walk ends at a barricade.
edges = []
for (n, w), parts in merged.items():
    for g in parts:
        q = g.intersection(INNER.exterior)
        for p in getattr(q, "geoms", [q]):
            if p.geom_type == "Point":
                t = g.project(p)
                a, b = g.interpolate(max(0, t - 1)), g.interpolate(min(g.length, t + 1))
                edges.append(dm(p.x, p.y) + [round(math.degrees(math.atan2(b.x - a.x, b.y - a.y))), round(w * 10)])


# ---- Ground, as triangles ----------------------------------------------------
def tiles(geom, near, far):
    """Cut into squares, bigger ones out past the last street, so no triangle is a long thin sliver."""
    shapely.prepare(geom)
    (x0, z0, x1, z1), close = geom.bounds, INNER.buffer(15)
    for i in range(int((x1 - x0) // far) + 1):
        for j in range(int((z1 - z0) // far) + 1):
            big = box(x0 + i * far, z0 + j * far, x0 + (i + 1) * far, z0 + (j + 1) * far)
            n = round(far / near) if big.intersects(close) else 1
            for a in range(n):
                for b in range(n):
                    s = far / n
                    x, z = big.bounds[0] + a * s, big.bounds[1] + b * s
                    yield box(x, z, x + s, z + s).intersection(geom)


def triangles(geom, cut=None):
    pts, index, seen = [], [], {}
    geom = geom.simplify(0.12)
    whole = [geom] if not cut else [g for t in tiles(geom, *cut) for g in getattr(t, "geoms", [t]) if g.geom_type == "Polygon" and g.area > 0.01]
    for t in (t for g in whole for t in shapely.constrained_delaunay_triangles(g).geoms):
        for x, z in list(orient(t, 1).exterior.coords)[:3]:
            k = (round(x, 1), round(z, 1))
            if k not in seen:
                seen[k] = len(pts) // 2
                pts.extend(dm(x, z))
            index.append(seen[k])
    return {"p": pts, "i": index}


def outline(geom):
    geom = geom.simplify(0.12)
    return [flat(ring.coords) for g in getattr(geom, "geoms", [geom]) for ring in [g.exterior, *g.interiors] if ring.length > 6]


def named(n, w, parts):
    line = shapely.line_merge(unary_union(parts)).intersection(OUTER).simplify(0.3)
    return [{"n": n, "w": round(w * 10), "p": flat(g.coords)} for g in getattr(line, "geoms", [line]) if g.length > 20]


# The lie of the land, every two metres, as steps of 5 cm from the last one.
STEP = 2
gx = np.arange(GROUND[0], GROUND[2] + 0.1, STEP)
gz = np.arange(GROUND[1], GROUND[3] + 0.1, STEP)
level = float(survey.height(*CENTER))
# The duckpin lane (DUCKPINS in layout.ts) needs somewhere flat.
lot = (slice(*((np.array([-303, -295]) + CENTER[1] - survey.z0) / survey.CELL).astype(int)), slice(*((np.array([-379, -360]) + CENTER[0] - survey.x0) / survey.CELL).astype(int)))
survey.ground[lot] = float(survey.height(CENTER[0] - 363, CENTER[1] - 299))
grid = np.round((survey.height(*np.meshgrid(gx, gz)) - level) * 20).astype(int)
steps = np.zeros(grid.shape, np.int8)
for i, row in enumerate(grid):
    at = 0 if not i else first
    for j, v in enumerate(row):
        steps[i, j] = max(-127, min(127, v - at))
        at += int(steps[i, j])
        if not j:
            first = at
hill = {"at": dm(GROUND[0], GROUND[1]), "step": STEP * 10, "w": len(gx), "h": len(gz), "d": base64.b64encode(steps.tobytes()).decode()}
for b in out_buildings:
    b["g"] -= cm(level)
yard = box(*GROUND).difference(unary_union([road, walk, alley]))

data = {
    "hill": hill,
    "yard": triangles(yard, (12, 36)),
    "release": RELEASE,
    "bounds": dm(INNER.bounds[0], INNER.bounds[1]) + dm(INNER.bounds[2], INNER.bounds[3]),
    "streets": [s for (n, w), parts in merged.items() for s in named(n, w, parts)],
    "buildings": out_buildings,
    "lots": lots,
    "road": triangles(road),
    "walk": triangles(walk.buffer(-0.02)),
    "alley": triangles(alley.buffer(-0.02)),
    "curb": outline(road),
    "lamps": lamps, "poles": poles, "cars": cars, "trees": trees,
    "crossings": list(crossings.values()), "edges": edges,
}
json.dump(data, open(OUT, "w"), separators=(",", ":"))
print({k: (len(v) if hasattr(v, "__len__") else v) for k, v in data.items()}, os.path.getsize(OUT) // 1024, "KB")
print("lots", {k: len(v) for k, v in lots.items()}, "shops", sum(len(b.get("s", [])) for b in out_buildings))
print(sorted(s[0] for b in out_buildings for s in b.get("s", [])))
