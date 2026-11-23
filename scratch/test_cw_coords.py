import sqlite3
import struct
import math

def web_mercator_to_wgs84(x, y):
    lng = (x / 20037508.34) * 180
    lat = (y / 20037508.34) * 180
    lat = 180 / math.pi * (2 * math.atan(math.exp(lat * math.pi / 180)) - math.pi / 2)
    return lat, lng

def parse_linestring_coords(blob):
    if not blob or len(blob) < 8:
        return None
    flags = blob[3]
    envelope_type = (flags >> 1) & 0x07
    env_sizes = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}
    offset = 8 + env_sizes.get(envelope_type, 0)
    
    if len(blob) < offset + 5:
        return None
    wkb_endian = '<' if blob[offset] == 1 else '>'
    geom_type = struct.unpack(f"{wkb_endian}I", blob[offset+1:offset+5])[0]
    
    # 5 = MultiLineString (standard WKB MultiLineString: endian(1), type(4), num_lines(4), [LineString...])
    # 2 = LineString: endian(1), type(4), num_points(4), [points(16)...]
    raw_type = geom_type % 1000
    points = []
    if raw_type == 2: # LineString
        num_pts = struct.unpack(f"{wkb_endian}I", blob[offset+5:offset+9])[0]
        cur_offset = offset + 9
        for _ in range(num_pts):
            x, y = struct.unpack(f"{wkb_endian}2d", blob[cur_offset:cur_offset+16])
            points.append((x, y))
            cur_offset += 16
    elif raw_type == 5: # MultiLineString
        num_lines = struct.unpack(f"{wkb_endian}I", blob[offset+5:offset+9])[0]
        cur_offset = offset + 9
        for _ in range(num_lines):
            # sub linestring header
            sub_endian = '<' if blob[cur_offset] == 1 else '>'
            sub_num_pts = struct.unpack(f"{sub_endian}I", blob[cur_offset+5:cur_offset+9])[0]
            cur_offset += 9
            for _ in range(sub_num_pts):
                x, y = struct.unpack(f"{sub_endian}2d", blob[cur_offset:cur_offset+16])
                points.append((x, y))
                cur_offset += 16
    if not points:
        return None
    # midpoint
    mid_idx = len(points) // 2
    return points[mid_idx]

conn = sqlite3.connect("MapData/Crosswalks_4529752608002276516.gpkg")
cur = conn.cursor()
rows = cur.execute("SELECT FacilityID, LocationDescription, RoadCrossed, SHAPE FROM Crosswalk LIMIT 5").fetchall()
print("Parsed Crosswalk coordinates (EPSG 3857):")
for r in rows:
    pt = parse_linestring_coords(r[3])
    if pt:
        lat, lng = web_mercator_to_wgs84(pt[0], pt[1])
        print(f"  {r[0]}: {r[1]} (Crosses {r[2]}) -> Lat: {lat:.6f}, Lng: {lng:.6f}")
conn.close()
