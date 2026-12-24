"""Wall material and floors for each address, from Maryland's open property assessment data.

Only facts about the building are asked for: never who owns it or what it is worth.
"""
import json, os, re, urllib.parse, urllib.request, zlib

SOURCE = "https://opendata.maryland.gov/resource/ed4q-f8tm.json"
FIELDS = {
    "number": "premise_address_number_mdp_field_premsnum_sdat_field_20",
    "street": "premise_address_name_mdp_field_premsnam_sdat_field_23",
    "wall": "additional_c_a_m_a_data_dwelling_construction_code_mdp_field_strucnst_sdat_field_263",
    "style": "additional_c_a_m_a_data_building_style_code_and_description_mdp_field_strustyl_descstyl_sdat_field_264",
}
LAT, LON = "mdp_latitude_mdp_field_digycord_converted_to_wgs84", "mdp_longitude_mdp_field_digxcord_converted_to_wgs84"
WALLS = {
    "Siding": "frame", "Frame": "frame", "Wood Shingle": "frame", "Asbestos Shingle": "frame", "Stucco": "stucco",
    "Block": "concrete", "Brick": "brick", "Face Brick": "brick", "Stone": "stone", "1/2 Brick Siding": "brick", "1/2 Brick Frame": "brick",
}


def _key(street, number):
    """West 34th Street, 706 and W 34TH, 00706 are the same door."""
    words = [w for w in street.lower().split() if w not in ("west", "w", "street", "avenue", "road", "drive", "terrace", "place", "way", "st", "ave", "rd")]
    digits = re.match(r"0*(\d+)", number or "")
    return (" ".join(words), digits[1]) if digits else None


def download_records(path, west, south, east, north):
    if not os.path.exists(path):
        query = {
            "$limit": 10000,
            "$select": ",".join(f"{v} as {k}" for k, v in FIELDS.items()),
            "$where": f"{LAT} between {south} and {north} and {LON} between {west} and {east} and jurisdiction_code_mdp_field_jurscode='BACI'",
        }
        ask = urllib.request.Request(f"{SOURCE}?{urllib.parse.urlencode(query)}", headers={"User-Agent": "hampden-map-bake/1.0"})
        with urllib.request.urlopen(ask, timeout=90) as reply:
            rows = json.load(reply)
        with open(path, "w") as f:
            json.dump(rows, f)
    out = {}
    for r in json.load(open(path)):
        key = _key(r.get("street", ""), r.get("number", ""))
        if not key:
            continue
        wall = WALLS.get(r.get("wall", "").split(" (")[0])
        floors = re.search(r"(\d)(?: 1/2)? Story", r.get("style", ""))
        if wall or floors:
            out.setdefault(key, (wall, int(floors[1]) if floors else None))
    return out


def look_up(records, street, number):
    key = _key(street, number)
    wall, floors = records.get(key, (None, None))
    # The state writes down what a house is built of. Some of them wear Formstone over it.
    dice = zlib.crc32(repr(key).encode()) % 100
    if wall == "frame" and dice < 20 or wall == "brick" and dice < 12:
        wall = "formstone"
    return wall, floors
