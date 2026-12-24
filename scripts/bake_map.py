"""Turns Overture Maps data for Hampden into lib/hampden-map.json.

    pip install pyarrow shapely
    python3 scripts/bake_map.py

Overture's buildings and streets here come from OpenStreetMap (ODbL), so the
site has to keep its "© OpenStreetMap contributors" credit. Shop names come
from Overture Places (CDLA Permissive 2.0).

Units in the output are decimetres from the middle of the 700 block of W 34th
Street: +x is east, +z is south.
"""
import json, math, os, sys
from concurrent.futures import ThreadPoolExecutor
import shapely
from shapely import STRtree
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box, shape
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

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

buildings = []
for r in download("buildings", "building"):
    g = project(r["geometry"])
    if g.geom_type == "MultiPolygon":
        g = max(g.geoms, key=lambda p: p.area)
    if g.area < 6 or not g.centroid.within(OUTER):
        continue
    s = orient(Polygon(g.exterior).simplify(0.35), 1)
    if s.is_valid and s.area > 5:
        buildings.append((s, r))
polys = [b for b, _ in buildings]
tree = STRtree(polys)
solid = unary_union([p.buffer(0.05) for p in polys])

road = unary_union([g.buffer(w, cap_style="round") for g, _, w in streets]).intersection(OUTER)
road = road.difference(solid.buffer(1.2)).buffer(-1.5).buffer(1.5)
walk = road.buffer(3.0).difference(road).difference(solid)
alley = unary_union([g.buffer(w, cap_style="flat") for g, _, w in alleys]).intersection(OUTER)
alley = alley.difference(road).difference(solid)
curb_cut = alley.buffer(0.4)
walls = solid.buffer(0.5)
for area in (road, walk, curb_cut, walls):
    shapely.prepare(area)

# ---- Buildings -----------------------------------------------------------
lines = STRtree([g for g, _, _ in streets])


def street_ahead(x, z, nx, nz):
    """Distance and name of the first street met walking out of a wall, if no building is in the way."""
    ray = LineString([(x + nx * 0.4, z + nz * 0.4), (x + nx * 34, z + nz * 34)])
    best = None
    for i in lines.query(ray):
        p = ray.intersection(streets[i][0])
        if not p.is_empty:
            d = p.distance(Point(x, z))
            if best is None or d < best[0]:
                best = (d, streets[i][1])
    if best:
        sight = LineString([(x + nx * 0.6, z + nz * 0.6), (x + nx * best[0], z + nz * best[0])])
        if any(polys[i].intersects(sight) for i in tree.query(sight)):
            return None
    return best


out_buildings, lots = [], {"north": [], "south": []}
fronts = {}
for index, (p, r) in enumerate(buildings):
    c = p.centroid
    inner = INNER.contains(c)
    ring = list(p.exterior.coords)[:-1]
    n = len(ring)
    edges, faces = [], []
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
        if inner and w > 2.4:
            s = street_ahead(mx, mz, nx, nz)
            if s:
                on_avenue = s[1] == "West 36th Street" and s[0] < 22
                on_34th = s[1] == "West 34th Street" and s[0] < 16 and -62 < c.x - CENTER[0] < 62
                faces.append(((s[0] - (40 if on_avenue or on_34th else 0)) - min(w, 9) * 0.6, i, s))
    front = None
    if faces:
        faces.sort()
        _, front, s = faces[0]
        for _, i, _ in faces:
            edges[i] = 3
        edges[front] = 2
        fronts[index] = (front, s)
    floors = r["num_floors"]
    small = p.area < 42
    if not floors:
        floors = 1 if small else 2 if r["class"] in ("house", "semidetached_house", "terrace", "detached", None) else 2 + (index % 3 == 0)
    if r["height"] and not small:
        floors = max(floors, min(5, round(r["height"] / 3.3)))
    kind = "church" if r["class"] == "church" else "shed" if small or r["class"] in ("garage", "shed", "garages") else "house"
    if p.area > 420 and kind == "house":
        kind = "hall"
    b = {"p": flat(ring), "e": "".join(map(str, edges)), "f": int(floors)}
    if kind != "house":
        b["k"] = kind
    if front is not None:
        half = next((w for _, n, w in streets if n == fronts[index][1][1]), 4.4)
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

# ---- Shops on the Avenue ---------------------------------------------------
PUBLIC = {
    "restaurant": "Restaurant", "bar": "Bar", "cafe": "Café", "coffee_shop": "Coffee shop", "casual_eatery": "Food and sweets",
    "fashion_and_apparel_store": "Clothing and jewelry", "second_hand_store": "Vintage and antiques", "flowers_and_gifts_store": "Gifts",
    "books_music_and_video_store": "Books and music", "hardware_home_and_garden_store": "Home goods", "art_gallery": "Gallery",
    "personal_or_beauty_service": "Salon", "sporting_goods_store": "Skate shop", "specialty_school": "Cooking school",
    "personal_care_and_beauty_store": "Beauty shop", "pharmacy_and_drug_store": "Pharmacy", "food_and_beverage_store": "Food and drink",
    "convenience_store": "Convenience store", "non_alcoholic_beverage_venue": "Tea shop",
}
# Cafe Hon closed in 2022; some listings have not noticed.
FIRST = {"The Charmery Hampden", "Golden West Cafe", "The Food Market", "Ma Petite Shoe"}
claims = {}
for r in download("places", "place"):
    g = project(r["geometry"])
    kind = PUBLIC.get(r.get("basic_category"))
    address = ((r["addresses"] or [{}])[0].get("freeform") or "").replace("Street", "St")
    if not kind or r.get("operating_status") != "open" or r["confidence"] < 0.9:
        continue
    if "W 36th St" not in address and not ("Chestnut Ave" in address and abs(g.y - 822) < 25):
        continue
    label = name(r)
    if any(k in label for k in ("LLC", "Llc", "Corporation", "Kitsos", "Lost & Found", "Corridor Inc", "Cafe Hon")) or len(label) > 34:
        continue
    near = []
    for i in tree.query(g.buffer(9)):
        if i in fronts and fronts[i][1][1] == "West 36th Street" and polys[i].area > 42:
            near.append((polys[i].distance(g), int(i)))
    if near and min(near)[0] < 8:
        claims.setdefault(min(near)[1], []).append((-r["confidence"] - (label in FIRST), label, kind, address.split(" St")[0] + " St" if " St" in address else address))
for i, found in claims.items():
    front, _ = fronts[i]
    ring = list(polys[i].exterior.coords)
    w = math.dist(ring[front], ring[front + 1])
    seen, shops = set(), []
    for _, label, kind, address in sorted(found):
        if label.split()[0] not in seen and len(shops) < max(1, int(w // 5.5)):
            seen.add(label.split()[0])
            shops.append([label, kind, address])
    out_buildings[i]["s"] = shops
# Everything else facing the Avenue still has a shopfront.
for i, (front, s) in fronts.items():
    if s[1] == "West 36th Street" and s[0] < 20 and -575 < polys[i].centroid.x - CENTER[0] < -60 and "k" not in out_buildings[i]:
        out_buildings[i].setdefault("s", [])

# ---- Named places worth labelling -------------------------------------------
KEEP = {
    "Hampden Hall", "Saint Luke's Evangelical Lutheran Church", "Grace Hampden Methodist Church", "Hampden United Methodist Church",
    "Hampden Branch Enoch Pratt Free Library", "Hampden Elementary/Middle School", "Royal Farms", "The Wine Source", "Hampden Family Center",
}
for i, (p, r) in enumerate(buildings):
    if name(r) in KEEP and INNER.contains(p.centroid):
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
                        elif step % 4 == 1 and n in ("West 36th Street", "Roland Avenue", "Keswick Road", "West 37th Street", "Beech Avenue") and hash((round(p.y), s)) % 3:
                            trees.append(dm(post.x, post.y))
            along += 6.4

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
def triangles(geom):
    pts, index, seen = [], [], {}
    geom = geom.simplify(0.12)
    for t in shapely.constrained_delaunay_triangles(geom).geoms:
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


data = {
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
