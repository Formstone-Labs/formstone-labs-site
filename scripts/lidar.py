"""Measures Hampden from the USGS 3DEP laser survey (2014, public domain).

The survey gives the lie of the land, and for each footprint: where the porch
stops and the wall starts, how tall the house is front and back, where the
kitchen ell steps down, and what sort of roof it has.
"""
import io, json, math, os, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import shapely
from scipy.ndimage import distance_transform_edt, gaussian_filter, maximum_filter, median_filter
from scipy.spatial import cKDTree

SURVEY = "USGS_LPC_MD_PA_SandySupp_2014_LAS_2016"
BASE = f"https://s3-us-west-2.amazonaws.com/usgs-lidar-public/{SURVEY}/"
EARTH = 6378137


def download(path, bbox, to_local):
    """Every return inside bbox, as x, y, height, class, return, returns."""
    if os.path.exists(path):
        return np.load(path)
    import laspy

    get = lambda p: urllib.request.urlopen(BASE + p, timeout=60).read()
    b = json.loads(get("ept.json"))["bounds"]
    size = b[3] - b[0]
    merc = lambda lon, lat: (math.radians(lon) * EARTH, math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * EARTH)
    (x0, y0), (x1, y1) = merc(bbox[0], bbox[1]), merc(bbox[2], bbox[3])

    def hit(key):
        d, x, y, _ = map(int, key.split("-"))
        s = size / 2**d
        return b[0] + x * s < x1 and b[0] + (x + 1) * s > x0 and b[1] + y * s < y1 and b[1] + (y + 1) * s > y0

    keys, todo = [], ["0-0-0-0"]
    while todo:
        found = ThreadPoolExecutor(16).map(lambda k: json.loads(get(f"ept-hierarchy/{k}.json")), todo)
        todo = []
        for page in found:
            for k, v in page.items():
                if hit(k):
                    (todo if v == -1 else keys).append(k)

    def read(key):
        las = laspy.read(io.BytesIO(get(f"ept-data/{key}.laz")))
        x, y = np.asarray(las.x), np.asarray(las.y)
        m = (x > x0) & (x < x1) & (y > y0) & (y < y1)
        lon = np.degrees(x[m] / EARTH)
        lat = np.degrees(2 * np.arctan(np.exp(y[m] / EARTH)) - math.pi / 2)
        lx, lz = to_local(lon, lat)
        rest = [np.asarray(a)[m] for a in (las.z, las.classification, las.return_number, las.number_of_returns)]
        return np.column_stack((lx, lz, *rest))

    out = np.concatenate(list(ThreadPoolExecutor(24).map(read, keys))).astype(np.float32)
    np.save(path, out)
    return out


class Survey:
    CELL = 0.5

    def __init__(self, points, area, solid, paved):
        """`area` is (x0, z0, x1, z1). `solid` is every footprint, `paved` the roads and sidewalks."""
        p = points[(points[:, 3] != 7)].copy()
        p[:, 1] += 0.5  # the footprints and the survey disagree by half a metre
        self.p = p
        self.x0, self.z0 = area[0], area[1]
        self.w, self.h = (int((area[2] - area[0]) / self.CELL) + 1, int((area[3] - area[1]) / self.CELL) + 1)
        ground = p[p[:, 3] == 2]
        low = np.full((self.h, self.w), 1e9, np.float32)
        i, j, k = self._cells(ground)
        np.minimum.at(low, (i, j), ground[k, 2])
        near = distance_transform_edt(low > 1e8, return_distances=False, return_indices=True)
        bare = gaussian_filter(low[tuple(near)], 2.4)
        # The survey's own ground misses front yards held up by a wall. Take
        # the lowest returns there instead, where they agree with each other.
        last = p[(p[:, 4] == p[:, 5])]
        tree = cKDTree(last[:, :2])
        step = 2
        gi, gj = np.mgrid[0 : self.h : step, 0 : self.w : step]
        gx, gz = self.x0 + gj.ravel() * self.CELL, self.z0 + gi.ravel() * self.CELL
        shapely.prepare(solid)
        shapely.prepare(paved)
        yard = ~shapely.contains_xy(solid.buffer(0.6), gx, gz) & ~shapely.contains_xy(paved.buffer(0.4), gx, gz)
        rise = np.zeros(len(gx), np.float32)
        base = bare[gi, gj].ravel()
        idx = np.flatnonzero(yard)
        for n, near in zip(idx, tree.query_ball_point(np.column_stack((gx[idx], gz[idx])), 1.0)):
            if len(near) < 4:
                continue
            z = np.sort(last[near, 2] - base[n])
            q = [z[int(t)] + (z[min(len(z) - 1, int(t) + 1)] - z[int(t)]) * (t % 1) for t in (0.2 * (len(z) - 1), 0.6 * (len(z) - 1))]
            if 0.3 < q[0] < 2.8 and q[1] - q[0] < 0.8:
                rise[n] = q[0]
        rise = median_filter(rise.reshape(gi.shape), 3)
        # A yard goes on underneath its house.
        known = yard.reshape(gi.shape)
        under = shapely.contains_xy(solid, gx, gz).reshape(gi.shape)
        near = distance_transform_edt(~known, return_distances=False, return_indices=True)
        spread = np.where(under, rise[tuple(near)], rise)
        lift = np.kron(spread, np.ones((step, step), np.float32))[: self.h, : self.w]
        on = shapely.contains_xy(paved, *self._grid()).reshape(self.h, self.w)
        soft = gaussian_filter(np.where(on, 0, lift), 0.9)
        # Streets are graded smoother than the survey sees them.
        weight = gaussian_filter(on.astype(np.float32), 5) + 1e-3
        graded = gaussian_filter(np.where(on, bare, 0), 5) / weight
        self.ground = np.where(on, graded * 0.8 + bare * 0.2, bare + soft).astype(np.float32)
        self.ground = gaussian_filter(self.ground, 0.8)
        self.above = p[:, 2] - self.height(p[:, 0], p[:, 1])
        self.tree = cKDTree(p[:, :2])

    def _grid(self):
        j, i = np.meshgrid(np.arange(self.w), np.arange(self.h))
        return self.x0 + j.ravel() * self.CELL, self.z0 + i.ravel() * self.CELL

    def _cells(self, p):
        i = ((p[:, 1] - self.z0) / self.CELL).round().astype(int)
        j = ((p[:, 0] - self.x0) / self.CELL).round().astype(int)
        k = (i >= 0) & (i < self.h) & (j >= 0) & (j < self.w)
        return i[k], j[k], k

    def height(self, x, z):
        i = np.clip(((np.asarray(z) - self.z0) / self.CELL).round().astype(int), 0, self.h - 1)
        j = np.clip(((np.asarray(x) - self.x0) / self.CELL).round().astype(int), 0, self.w - 1)
        return self.ground[i, j]

    def measure(self, poly, front, church=False, roof=None, lower=None):
        """Heights above the ground at the front door. `front` is x, z, nx, nz, width of the front edge."""
        fx, fz, nx, nz, width = front
        along = np.linspace(-0.35, 0.35, 5) * width
        out_by = np.array([0.5, 1.0])[:, None]
        base = float(np.median(self.height(fx + nz * along + nx * out_by, fz - nx * along + nz * out_by)))
        c = poly.centroid
        ring = np.asarray(poly.exterior.coords)
        reach = np.hypot(ring[:, 0] - c.x, ring[:, 1] - c.y).max() + 1
        idx = np.asarray(self.tree.query_ball_point((c.x, c.y), reach), int)
        out = {"base": base}
        if len(idx) < 12:
            return out
        p = self.p[idx]
        y = p[:, 2] - base
        u = (p[:, 0] - fx) * nz - (p[:, 1] - fz) * nx
        v = -((p[:, 0] - fx) * nx + (p[:, 1] - fz) * nz)
        depth = float((-((ring[:, 0] - fx) * nx + (ring[:, 1] - fz) * nz)).max())
        inside = shapely.contains_xy(poly.buffer(0.15), p[:, 0], p[:, 1]) & (p[:, 4] == 1) & (y > 1.7) & (np.abs(u) < width / 2 - min(0.3, width * 0.08))
        if inside.sum() < 10:
            inside = shapely.contains_xy(poly, p[:, 0], p[:, 1]) & (p[:, 4] == 1) & (y > 1.7)
            if inside.sum() < 6:
                return out
        u, v, y = u[inside], v[inside], y[inside]
        if lower:
            u, v, y = (a[y < lower + 0.6] for a in (u, v, y))
            if len(y) < 6:
                return {**out, "steps": [{"from": 0.0, "to": depth, "kind": "flat", "h0": lower, "h1": lower - 0.4}], "depth": depth}
        # Median height every half metre back from the front edge.
        n = max(2, int(math.ceil(depth / 0.5)))
        bins = np.full(n, np.nan)
        for k in range(n):
            m = (v >= k * 0.5) & (v < (k + 1) * 0.5)
            if m.sum() > 1:
                bins[k] = np.median(y[m])
        good = np.flatnonzero(~np.isnan(bins))
        if not len(good):
            return out
        bins = np.interp(np.arange(n), good, bins[good])
        body = float(np.percentile(bins[: min(n, 18)], 80))
        if n > 12 and not church:
            # Branches over the front yard read as a tower on the front of the house.
            behind = float(np.median(bins[8 : min(n, 17)]))
            lead = bins[:8] > behind + 1.6
            if 0 < lead.sum() < 7 and behind > 4.6:
                keep = ~((v < 4) & (y > behind + 1.3))
                u, v, y = u[keep], v[keep], y[keep]
                bins[:8] = np.where(lead, np.nan, bins[:8])
                fine = np.flatnonzero(~np.isnan(bins))
                bins = np.interp(np.arange(n), fine, bins[fine])
                body = min(body, behind + 0.5)
        wall = int(np.argmax(bins > body - 1.1))
        if width < 14 and not church:
            # Under a roof that climbs from the street, the wall is at the first jump.
            for k in range(1, min(11, n)):
                before = float(np.median(bins[:k]))
                if 2.0 < before < 5.6 and bins[k] - before > 1.4 and bins[min(n - 1, k + 1)] - before > 1.6 and bins[k] > 4.8:
                    wall = min(wall, k) if wall else k
                    break
        porch = 0.0
        if wall and wall * 0.5 <= 5 and width < 14:
            before = bins[:wall]
            porch = wall * 0.5
            # The step usually falls inside a half metre; settle it with the points.
            near = np.sort(v[(np.abs(v - porch) < 1.2) & (y > min(body - 1.1, bins[wall] - 0.8))])
            if len(near) > 3:
                porch = float(np.percentile(near, 4))
            low = np.median(before)
            if porch < 0.7:
                porch, wall = 0.0, 0
            elif 2.0 < low < body - 1.5:
                out["porch"] = [round(porch, 2), round(float(low), 2)]
            else:
                out["porch"] = [round(porch, 2), 0]
        else:
            wall = 0
        if out.get("porch") and out["porch"][1]:
            # Some footprints stop short of the porch's edge.
            eave = p[:, 2] - base
            q = (p[:, 4] == 1) & (np.abs((p[:, 0] - fx) * nz - (p[:, 1] - fz) * nx) < width / 2 - 0.3)
            ahead = (p[:, 0] - fx) * nx + (p[:, 1] - fz) * nz
            more = 0.0
            while more < 2:
                m = q & (ahead >= more) & (ahead < more + 0.3)
                if m.sum() < 2 or (np.abs(eave[m] - out["porch"][1]) < 0.7).mean() < 0.5:
                    break
                more += 0.3
            out["porch"].append(round(more, 2))
        # Main block, then whatever steps down behind it.
        steps, start = [], wall
        if church:
            steps, start = [self._roof(u, v, y, width, 0, depth, roof or True)], n
            top = y > steps[0]["h1"] + 1.8
            if top.sum() > 12:
                out["tower"] = [float(np.median(u[top])), float(np.median(v[top])), float(np.percentile(y[top], 75))]
        while start < n and len(steps) < 3:
            end = n
            for k in range(start + 5, n - 1):
                trend = np.median(bins[max(start, k - 6) : k])
                if abs(bins[k] - trend) > 1.3 and abs(bins[min(n - 1, k + 1)] - trend) > 1.3 and abs(bins[min(n - 1, k + 2)] - trend) > 1.1:
                    end = k
                    break
            if n - end < 3:
                end = n
            m = (v >= start * 0.5 + 0.3) & (v < end * 0.5 - 0.2)
            if m.sum() < 6:
                m = (v >= start * 0.5) & (v <= end * 0.5)
            if m.sum() >= 4:
                steps.append(self._roof(u[m], v[m], y[m], width, start * 0.5, min(depth, end * 0.5), None if steps else roof))
            start = end
        if steps:
            steps[0]["from"] = porch
            out["steps"] = steps
        out["depth"] = depth
        return out

    def _roof(self, u, v, y, width, a, b, pitched=None):
        mid = np.median(y)
        k = np.abs(y - mid) < (6 if pitched else 4)
        u, v, y = u[k], v[k], y[k]

        def fit(columns):
            A = np.column_stack(columns + [np.ones(len(y))])
            w = np.ones(len(y))
            for _ in range(7):
                s = np.linalg.lstsq(A * w[:, None], y * w, rcond=None)[0]
                e = np.abs(y - A @ s)
                w = 1 / np.sqrt(np.maximum(e, 0.05))
            return float(np.minimum(e, 1).mean()), s

        length = max(b - a, 1.0)
        flat, s = fit([v - a])
        front = float(s[1] + s[0] * 0.2)
        back = float(s[1] + s[0] * (length - 0.2))
        out = {"from": a, "to": b, "kind": "flat", "h0": front, "h1": back, "rough": round(flat, 2)}
        if not pitched and (len(y) < 40 or flat < 0.17):
            return out
        e1, s1 = fit([np.abs(u - np.median(u))])
        ridge = min(((fit([np.abs(v - r)]), r) for r in np.linspace(a + length * 0.25, a + length * 0.75, 9)), key=lambda t: t[0][0])
        (e2, s2), r = ridge
        if pitched or (min(e1, e2) < flat * 0.66 and min(e1, e2) < 0.35):
            if pitched in ("front", "side"):
                e1, e2 = (0, 1) if pitched == "front" else (1, 0)
            if e1 < e2 and -s1[0] > 0.25:
                out.update(kind="front", h0=float(s1[1] + s1[0] * width / 2), h1=float(s1[1]))
            elif e2 <= e1 and -s2[0] > 0.25:
                out.update(kind="side", h0=float(s2[1] + s2[0] * (r - a)), h1=float(s2[1]), ridge=float(r))
        return out

    def misfit(self, poly, height):
        """How much of a roof is more than a metre from where the survey found it."""
        p = self.over(poly.buffer(-0.4))
        return 0 if len(p) < 20 else float(np.mean([abs(height(x, z) - y) > 1 for x, z, y in p[:: max(1, len(p) // 150)]]))

    def over(self, poly):
        if poly.is_empty:
            return np.zeros((0, 3))
        c = poly.centroid
        ring = np.asarray(poly.convex_hull.exterior.coords)
        idx = np.asarray(self.tree.query_ball_point((c.x, c.y), np.hypot(ring[:, 0] - c.x, ring[:, 1] - c.y).max()), int)
        if not len(idx):
            return np.zeros((0, 3))
        p = self.p[idx]
        p = p[shapely.contains_xy(poly, p[:, 0], p[:, 1]) & (p[:, 4] == 1)]
        return p[:, :3]

    def mosaic(self, poly, front, cell=2.6):
        """For a roof that is not one shape: flat pieces, squared up with the street."""
        fx, fz, nx, nz, _ = front
        p = self.over(poly)
        u = (p[:, 0] - fx) * nz - (p[:, 1] - fz) * nx
        v = -((p[:, 0] - fx) * nx + (p[:, 1] - fz) * nz)
        found = {}
        for i, j, y in zip(np.floor(u / cell).astype(int), np.floor(v / cell).astype(int), p[:, 2]):
            found.setdefault((i, j), []).append(y)
        found = {k: float(np.median(y)) for k, y in found.items() if len(y) > 5}
        levels = []
        for y in sorted(found.values()):
            if levels and y - levels[-1][0] < 1.1:
                levels[-1].append(y)
            else:
                levels.append([y])
        square = lambda i, j: shapely.Polygon([(fx + nz * a - nx * b, fz - nx * a - nz * b) for a, b in ((i * cell, j * cell), ((i + 1) * cell, j * cell), ((i + 1) * cell, (j + 1) * cell), (i * cell, (j + 1) * cell))])
        out = []
        for level in levels:
            cells = [square(*k).buffer(0.01, join_style="mitre") for k, y in found.items() if level[0] <= y <= level[-1]]
            out.append((shapely.unary_union(cells).buffer(-0.01, join_style="mitre").intersection(poly), float(np.median(level))))
        return out

    def trees(self, solid, keep):
        """Crowns: x, z, height, radius."""
        p = self.p
        m = (self.above > 3.2) & (self.above < 32) & (p[:, 5] > 1)
        q = p[m]
        cell = 1.0
        w, h = int(self.w * self.CELL / cell) + 1, int(self.h * self.CELL / cell) + 1
        i = ((q[:, 1] - self.z0) / cell).astype(int).clip(0, h - 1)
        j = ((q[:, 0] - self.x0) / cell).astype(int).clip(0, w - 1)
        top = np.zeros((h, w), np.float32)
        np.maximum.at(top, (i, j), self.above[m])
        full = gaussian_filter((top > 0).astype(np.float32), 1.2)
        crown = gaussian_filter(top, 1.1)
        peak = (crown == maximum_filter(crown, 5)) & (crown > 2.6) & (full > 0.5)
        shapely.prepare(solid)
        out = []
        for i, j in np.argwhere(peak):
            x, z = self.x0 + (j + 0.5) * cell, self.z0 + (i + 0.5) * cell
            if not keep(x, z) or shapely.contains_xy(solid, x, z):
                continue
            tall = float(top[max(0, i - 2) : i + 3, max(0, j - 2) : j + 3].max())
            r = 1
            while r < 9:
                ring = [(i + round(math.sin(t) * r), j + round(math.cos(t) * r)) for t in np.linspace(0, 6.28, 13)[:-1]]
                hits = sum(0 <= a < h and 0 <= b < w and full[a, b] > 0.42 and crown[a, b] > crown[i, j] * 0.35 for a, b in ring)
                if hits < 6:
                    break
                r += 1
            if tall > 4 and r >= 2:
                out.append((x, z, tall, float(r)))
        return out
