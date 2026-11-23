import sqlite3
import math
import struct
import json

def oregon_south_to_wgs84(x_ft, y_ft):
    a = 6378137.0
    f = 1 / 298.257222101
    e = math.sqrt(2 * f - f * f)
    phi0 = math.radians(41.66666666666667)
    phi1 = math.radians(42.33333333333333)
    phi2 = math.radians(44.0)
    lam0 = math.radians(-120.5)
    x = x_ft * 0.3048
    y = y_ft * 0.3048
    x0 = 1500000.0
    y0 = 0.0
    m1 = math.cos(phi1) / math.sqrt(1 - e**2 * math.sin(phi1)**2)
    m2 = math.cos(phi2) / math.sqrt(1 - e**2 * math.sin(phi2)**2)
    t0 = math.tan(math.pi/4 - phi0/2) / ((1 - e*math.sin(phi0))/(1 + e*math.sin(phi0)))**(e/2)
    t1 = math.tan(math.pi/4 - phi1/2) / ((1 - e*math.sin(phi1))/(1 + e*math.sin(phi1)))**(e/2)
    t2 = math.tan(math.pi/4 - phi2/2) / ((1 - e*math.sin(phi2))/(1 + e*math.sin(phi2)))**(e/2)
    n = (math.log(m1) - math.log(m2)) / (math.log(t1) - math.log(t2))
    F = m1 / (n * (t1**n))
    rho0 = a * F * (t0**n)
    xp = x - x0
    yp = rho0 - (y - y0)
    rho = math.copysign(math.sqrt(xp**2 + yp**2), n)
    theta = math.atan2(xp, yp)
    t = (rho / (a * F))**(1 / n)
    phi = math.pi/2 - 2 * math.atan(t)
    for _ in range(5):
        phi = math.pi/2 - 2 * math.atan(t * ((1 - e*math.sin(phi))/(1 + e*math.sin(phi)))**(e/2))
    lam = theta / n + lam0
    return round(math.degrees(phi), 6), round(math.degrees(lam), 6)

def web_mercator_to_wgs84(x, y):
    lng = (x / 20037508.34) * 180
    lat = (y / 20037508.34) * 180
    lat = 180 / math.pi * (2 * math.atan(math.exp(lat * math.pi / 180)) - math.pi / 2)
    return round(lat, 6), round(lng, 6)

def parse_linestring(blob):
    if not blob or len(blob) < 8: return None
    flags = blob[3]
    offset = 8 + {0:0, 1:32, 2:48, 3:48, 4:64}[(flags >> 1) & 7]
    if len(blob) < offset + 5: return None
    wkb_endian = '<' if blob[offset] == 1 else '>'
    geom_type = struct.unpack(f"{wkb_endian}I", blob[offset+1:offset+5])[0] % 1000
    points = []
    if geom_type == 2:
        num_pts = struct.unpack(f"{wkb_endian}I", blob[offset+5:offset+9])[0]
        cur = offset + 9
        for _ in range(num_pts):
            points.append(struct.unpack(f"{wkb_endian}2d", blob[cur:cur+16]))
            cur += 16
    elif geom_type == 5:
        num_lines = struct.unpack(f"{wkb_endian}I", blob[offset+5:offset+9])[0]
        cur = offset + 9
        for _ in range(num_lines):
            sub_pts = struct.unpack(f"{wkb_endian}I", blob[cur+5:cur+9])[0]
            cur += 9
            for _ in range(sub_pts):
                points.append(struct.unpack(f"{wkb_endian}2d", blob[cur:cur+16]))
                cur += 16
    return points[len(points)//2] if points else None

def parse_point(blob):
    if not blob or len(blob) < 8: return None
    flags = blob[3]
    offset = 8 + {0:0, 1:32, 2:48, 3:48, 4:64}[(flags >> 1) & 7]
    if len(blob) < offset + 21: return None
    wkb_endian = '<' if blob[offset] == 1 else '>'
    geom_type = struct.unpack(f"{wkb_endian}I", blob[offset+1:offset+5])[0] % 1000
    if geom_type == 1:
        return struct.unpack(f"{wkb_endian}2d", blob[offset+5:offset+21])
    return None

results = {
    "sidewalks_missing_material": [],
    "crosswalks_missing_signals": [],
    "curb_ramps_pending_compliance": []
}

# 1. Sidewalks
conn = sqlite3.connect("MapData/Sidewalk_476366411193412316.gpkg")
cur = conn.cursor()
rows = cur.execute("""
    SELECT FacilityID, LocationDescription, StreetSegment, StreetClass, Material, SWWidth, SHAPE
    FROM Sidewalk
    WHERE SWStatus = 'PRESENT' AND (Material IS NULL OR Material = '' OR UPPER(Material) IN ('OTHER', 'UNKNOWN'))
    LIMIT 25
""").fetchall()

for r in rows:
    pt = parse_linestring(r[6])
    if pt:
        lat, lng = oregon_south_to_wgs84(pt[0], pt[1])
        results["sidewalks_missing_material"].append({
            "id": r[0],
            "location": r[1] or f"Near {r[2]}",
            "street_segment": r[2],
            "street_class": r[3],
            "current_material": r[4] or "MISSING",
            "lat": lat,
            "lng": lng,
            "issue": "Sidewalk exists (PRESENT) but surface material is completely unspecified."
        })
conn.close()

# 2. Crosswalks
conn = sqlite3.connect("MapData/Crosswalks_4529752608002276516.gpkg")
cur = conn.cursor()
rows = cur.execute("""
    SELECT FacilityID, LocationDescription, RoadCrossed, CrosswalkType, Signalized, Signed, SHAPE
    FROM Crosswalk
    WHERE Signalized IS NULL AND Signed IS NULL
    LIMIT 25
""").fetchall()

for r in rows:
    pt = parse_linestring(r[6])
    if pt:
        lat, lng = web_mercator_to_wgs84(pt[0], pt[1])
        results["crosswalks_missing_signals"].append({
            "id": r[0],
            "location": r[1] or f"Crosses {r[2]}",
            "road_crossed": r[2],
            "type": r[3],
            "lat": lat,
            "lng": lng,
            "issue": f"Crosswalk is recorded as '{r[3]}' but signalized and signed status are both NULL."
        })
conn.close()

# 3. Curb Ramps
conn = sqlite3.connect("MapData/sCurbRamps_-2761074221624522230.gpkg")
cur = conn.cursor()
rows = cur.execute("""
    SELECT FacilityID, LocationDescription, Mainstreet, Crosstreet, Direction, Compliant, SHAPE
    FROM Curb_Ramps
    WHERE Compliant = 'PEN'
    LIMIT 25
""").fetchall()

for r in rows:
    pt = parse_point(r[6])
    if pt:
        lat, lng = web_mercator_to_wgs84(pt[0], pt[1])
        results["curb_ramps_pending_compliance"].append({
            "id": r[0],
            "intersection": f"{r[2]} & {r[3]}" if r[2] and r[3] else r[1],
            "direction": r[4],
            "lat": lat,
            "lng": lng,
            "issue": "ADA compliance status is marked 'PEN' (Pending field verification of ramp and truncated domes)."
        })
conn.close()

with open("scratch/sample_locations.json", "w") as f:
    json.dump(results, f, indent=2)

print("Generated sample locations:")
print("  Sidewalks missing material:", len(results["sidewalks_missing_material"]))
print("  Crosswalks missing signals:", len(results["crosswalks_missing_signals"]))
print("  Curb ramps pending compliance:", len(results["curb_ramps_pending_compliance"]))
