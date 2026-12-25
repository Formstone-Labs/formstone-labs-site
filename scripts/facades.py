"""What the front walls are made of, where it is written down.

From the building-by-building description in the Hampden Historic District
nomination to the National Register of Historic Places (NRIS 04001405, B-1372).
Street, first number, last number, wall, and "bay" where it mentions one.
"""

RECORDED = [
    ("Elm Avenue", 3618, 3620, "frame"), ("Elm Avenue", 3628, 3630, "frame"), ("Elm Avenue", 3632, 3632, "formstone"),
    ("Elm Avenue", 3634, 3634, "frame"), ("Elm Avenue", 3640, 3640, "frame"), ("Elm Avenue", 3642, 3652, "frame"),
    ("Elm Avenue", 3700, 3702, "frame"),
    ("Roland Avenue", 3604, 3608, "frame"), ("Roland Avenue", 3614, 3626, "stucco"), ("Roland Avenue", 3628, 3632, "brick"),
    ("Roland Avenue", 3634, 3636, "brick", "bay"), ("Roland Avenue", 3638, 3638, "brick"), ("Roland Avenue", 3640, 3642, "frame"),
    ("Roland Avenue", 3644, 3644, "brick"), ("Roland Avenue", 3646, 3646, "formstone"), ("Roland Avenue", 3623, 3625, "brick"),
    ("Roland Avenue", 3627, 3629, "frame"), ("Roland Avenue", 3631, 3631, "brick"), ("Roland Avenue", 3633, 3639, "frame"),
    ("Roland Avenue", 3543, 3545, "frame"), ("Roland Avenue", 3711, 3711, "brick"), ("Roland Avenue", 3713, 3713, "frame"),
    ("Roland Avenue", 3715, 3717, "brick"), ("Roland Avenue", 3712, 3722, "brick"),
    ("Hickory Avenue", 3628, 3648, "brick", "bay"), ("Hickory Avenue", 3613, 3629, "frame"), ("Hickory Avenue", 3601, 3601, "stucco"),
    ("Hickory Avenue", 3700, 3702, "stone", "bay"), ("Hickory Avenue", 3704, 3706, "brick"), ("Hickory Avenue", 3708, 3716, "stone", "bay"),
    ("West 37th Street", 1001, 1029, "brick"), ("West 37th Street", 1101, 1117, "brick", "bay"), ("West 37th Street", 903, 913, "frame"),
    ("West 37th Street", 914, 920, "brick"),
    ("West 36th Street", 1114, 1114, "brick"), ("West 36th Street", 1202, 1208, "brick"),
    ("Falls Road", 3608, 3608, "brick"), ("Falls Road", 3616, 3620, "brick"), ("Falls Road", 3658, 3678, "stucco", "bay"),
    ("Falls Road", 3701, 3707, "brick"), ("Falls Road", 3709, 3735, "frame"),
    ("Ash Street", 3420, 3455, "brick"), ("Ash Street", 3501, 3503, "frame"),
    ("Berry Street", 1300, 1424, "brick"),
    ("Keswick Road", 3317, 3317, "concrete"),
    # Two storeys with a bay upstairs, from published descriptions of the lights.
    ("West 34th Street", 709, 729, "brick", "bay"),
]


def recorded(street, number):
    try:
        n = int(number.split("-")[0].split(" ")[0])
    except ValueError:
        return None
    for name, lo, hi, wall, *more in RECORDED:
        # A range is one side of the street, except where both ends differ.
        if name == street and lo <= n <= hi and (n % 2 == lo % 2 or lo % 2 != hi % 2):
            return wall, bool(more)
    return None
