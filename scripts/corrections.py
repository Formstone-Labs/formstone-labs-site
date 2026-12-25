"""What the maps get wrong or leave out, found by checking every block.

The laser survey is from 2014 and the shop listings lag behind the street, so
these come from the National Register nomination, Baltimore Heritage, Doors Open
Baltimore and local news.
"""

# Torn down since the survey.
GONE = [("Elm Avenue", "3618"), ("Elm Avenue", "3620")]

# Landmarks drawn their own way: style, wall, floors, and a name for the sign.
# "tower" has a square tower, "gable" has none, "portico" has columns across the front.
LANDMARKS = {
    ("West 36th Street", "1014"): dict(v="tower", k="church", m="stone", n="Grace-Hampden Church"),
    ("West 36th Street", "800"): dict(v="gable", k="church", m="stone", n="St. Luke's Church"),
    ("Falls Road", "3451"): dict(v="portico", k="church", m="brick", n="Hampden United Methodist"),
    ("Falls Road", "3449"): dict(v="portico", k="church", m="brick", n="Hampden United Methodist"),
    ("Hickory Avenue", "3606"): dict(k="hall", m="brick", n="American Legion Post 2"),
    ("Falls Road", "3634"): dict(k="hall", m="brick", n="Extra Space Storage"),
    ("Keswick Road", "Royal"): dict(k="hall", m="brick", n="Royal Farms"),
    ("Falls Road", "3641"): dict(v="portico", k="hall", m="brick", f=1, n="Enoch Pratt Free Library"),
    ("Falls Road", "3649"): dict(v="gable", k="church", m="stone", n="Old Church on Falls"),
    ("West 37th Street", "1008"): dict(v="gable", k="church", m="stone", n="Hampden Mennonite Church"),
    ("Keswick Road", "3439"): dict(v="gable", k="church", m="brick"),
    ("Roland Avenue", "3647"): dict(v="gable", k="church", m="brick", n="Village Church"),
    ("Keswick Road", "3355"): dict(v="castle", k="hall", m="brick", f=3, n="The Castle"),
    ("Roland Avenue", "3700"): dict(k="hall", m="brick"),
    ("West 34th Street", "919"): dict(k="hall", m="brick", n="Post Office"),
    ("West 36th Street", "1100"): dict(v="bank", m="brick", f=1),
    ("West 36th Street", "1102"): dict(m="brick", f=3),
}

# Roofs the survey blurs, from the nomination: "front" has its gable to the street, "side" its eaves.
PITCHED = {
    ("Roland Avenue", "3640"): "front", ("Roland Avenue", "3642"): "front", ("Hickory Avenue", "3601"): "side",
    ("Hickory Avenue", "3613"): "front", ("Hickory Avenue", "3614"): "front", ("Berry Street", "620"): "front",
    ("Roland Avenue", "3637"): "side", ("Roland Avenue", "3639"): "side", ("West 37th Street", "1008"): "front", ("Elm Avenue", "3652"): "front",
}
FLOORS = {("Roland Avenue", "3638"): 2, ("Roland Avenue", "3646"): 2, ("West 37th Street", "902"): 2, ("West 37th Street", "906"): 2}
# Tree crowns the survey took for the roof: how tall the house can be.
LOWER = {("West 37th Street", "902"): 8, ("West 37th Street", "906"): 8, ("Hickory Avenue", "3370"): 7.5}
# Roofs too broken up to measure on their own: from, to and height of each part, going back from the street.
EAVES = {
    ("Hickory Avenue", "3443"): [(0, 10, 6.85), (10, 99, 3)], ("Roland Avenue", "3400"): [(0, 99, 7.2)], ("Roland Avenue", "3429"): [(0, 16, 7.2), (16, 99, 6.5)],
    ("West 33rd Street", "631"): [(0, 8.4, 7.9), (8.4, 99, 6.9)], ("Chestnut Avenue", "3531"): [(0, 99, 6.3)],
    ("Keswick Road", "3355"): [(0, 15.5, 13.6), (15.5, 99, 10.5)]}
# A nave with a gable to the street crossing another along it: the street gable in map metres,
# how far back the crossing is, ridge, slope, and what the low hall beside it comes to.
CROSS = {("West 36th Street", "1014"): dict(front=(-434.6, -274.8), back=9.6, ridge=14.2, slope=0.8, half=16.5, hall=6.5, tower=(9.1, 1.2, 16.4))}

# Porches hidden under branches: how deep, and how high the roof is, after the raw points or the houses either side.
PORCH = {
    ("Hickory Avenue", "3443"): (1.6, 3.5), ("Chestnut Avenue", "3359"): (2.2, 3.7), ("Chestnut Avenue", "3306"): (2.8, 3.9), ("Keswick Road", "3527"): (2.2, 3.7),
    ("Keswick Road", "3525"): (2.2, 3.7), ("Keswick Road", "3545"): (2.2, 3.7), ("West 33rd Street", "814"): (2.2, 3.7),
    ("Roland Avenue", "3606"): (2.2, 3.8), ("Roland Avenue", "3608"): (2.2, 3.8), ("West 37th Street", "1105"): (1.3, 4.5),
}
# Doors the address list leaves out, in map metres.
DOORS = [("West 36th Street", "1114", -498, -272), ("Falls Road", "3601", -523, -293), ("Keswick Road", "Royal", 83, -386)]
# Corners the map gives to a front that is really one wall.
STRAIGHT = [(-196.9, 18.2), (-81.8, -227.9), (-82.3, -227.8), (-82.2, -226.3), (-42.4, 17.9)]

# Homes the survey could not see past the porch of, and the neighbour built like them.
LIKE = {("West 34th Street", "700"): ("West 34th Street", "702")}

# Shops by address. An empty list means the one on file has gone.
SHOPS = {
    ("West 36th Street", "901"): [["Seppia", "Restaurant"]],
    ("West 36th Street", "1103"): [["Hana", "Restaurant"]],
    ("West 36th Street", "1115"): [["Raffy's", "Restaurant"]],
    ("West 36th Street", "851"): [["Tia's Italian Ice", "Food and sweets"]],
    ("West 36th Street", "853"): [],
    ("West 36th Street", "1005"): [["Milagro", "Gifts"]],
    ("West 36th Street", "1000"): [["The Duchess", "Restaurant"]],
    ("West 36th Street", "914"): [["Kandahar", "Restaurant"], ["Urban Oyster", "Restaurant"]],
    ("West 36th Street", "911"): [["Ekiben", "Restaurant"], ["Avenue Kitchen & Bar", "Restaurant"]],
    ("West 36th Street", "810"): [],
    ("West 36th Street", "807"): [["Baltimore Chef Shop", "Cooking school"]],
    ("West 36th Street", "809"): [["Charm City Chocolate", "Food and sweets"]],
    ("West 36th Street", "837"): [["Charlotte Elliott", "Vintage and antiques"]],
    ("West 36th Street", "1114"): [["HOTWAX", "Salon"]],
    ("West 36th Street", "1031"): [["Grano Pasta Bar", "Restaurant"]],
    ("West 36th Street", "849"): [["Balston Mercantile", "Gifts"]],
    ("West 36th Street", "902"): [["Arrow Yoga", "Yoga studio"]],
    ("West 36th Street", "1010"): [["M&T Bank", "Bank"]],
    ("Chestnut Avenue", "3531"): [["Howl", "Pet store"]],
    ("Elm Avenue", "3602"): [["Charm City Skin", "Salon"]],
    ("Falls Road", "3701"): [["Hampden Parks Liquors", "Liquor store"]],
    ("Keswick Road", "3524"): [["SacredSpace", "Yoga studio"]],
    ("Keswick Road", "3300"): [["Hampden Veterinary Hospital", "Vet"]],
    ("Falls Road", "3601"): [["7-Eleven", "Convenience store"]],
    ("West 33rd Street", "630"): [["7-Eleven", "Convenience store"]],
    ("Falls Road", "3626"): [["Nepenthe Brewing Co.", "Brewery"]],
    ("Falls Road", "3620"): [["Atomic Books", "Books and music"]],
    ("Chestnut Avenue", "3401"): [["Falkenhan's Hardware", "Hardware"]],
    ("Chestnut Avenue", "3400"): [["Asian Taste", "Restaurant"]],
    ("Chestnut Avenue", "3360"): [["Rocket To Venus", "Restaurant"]],
    ("Chestnut Avenue", "3528"): [["B Doughnut", "Food and sweets"]],
    ("Chestnut Avenue", "3520"): [["Foraged", "Restaurant"]],
    ("Chestnut Avenue", "3535"): [["Paulie Gee's", "Restaurant"]],
    ("Chestnut Avenue", "3500"): [["Bodhi Corner", "Restaurant"]],
    ("Chestnut Avenue", "3601"): [["Dylan's Oyster Cellar", "Restaurant"]],
    ("Keswick Road", "3600"): [["Ribaldi's Pizza & Subs", "Restaurant"]],
    ("Hickory Avenue", "3544"): [],
    ("Hickory Avenue", "3600"): [["The Bluebird", "Bar"]],
    ("Hickory Avenue", "3602"): [["Le Zinc", "Restaurant"]],
    ("Hickory Avenue", "3631"): [["Griffith's Tavern", "Bar"]],
}
# Shut after the fire of December 2025, but still standing.
SHUT = {"Falkenhan's Hardware"}
CLOSED = {"Five and Dime Ale House", "Souvlaki", "Arthouse", "Spro Coffee", "Trohv", "Dangerously Delicious Pies", "Hunting Ground", "the true vine record shop", "Cafe Hon"}


def about(table, addresses):
    for street, number in addresses:
        hit = table.get((street, number.split(" ")[0]))
        if hit is not None:
            return hit
    return None
