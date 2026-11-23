import math

# EPSG:2270 (NAD83 / Oregon South (ft)) inverse projection to WGS84
def oregon_south_to_wgs84(x_ft, y_ft):
    # Parameters for EPSG:2270
    a = 6378137.0 # GRS80 semi-major axis
    f = 1 / 298.257222101 # GRS80 flattening
    e = math.sqrt(2 * f - f * f)
    
    phi0 = math.radians(41.66666666666667) # Lat of origin: 41d40m
    phi1 = math.radians(42.33333333333333) # Std parallel 1: 42d20m
    phi2 = math.radians(44.0)               # Std parallel 2: 44d00m
    lam0 = math.radians(-120.5)            # Central meridian: -120d30m
    
    # Convert feet to meters (International Foot: 1 ft = 0.3048 m)
    x = x_ft * 0.3048
    y = y_ft * 0.3048
    
    # False Easting / Northing in meters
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
    
    # Iterative solution for latitude
    phi = math.pi/2 - 2 * math.atan(t)
    for _ in range(5):
        phi = math.pi/2 - 2 * math.atan(t * ((1 - e*math.sin(phi))/(1 + e*math.sin(phi)))**(e/2))
        
    lam = theta / n + lam0
    
    return math.degrees(phi), math.degrees(lam)

# Test on Bend coordinates: approx (3300000 ft, 390000 ft)
# Let's read a real row from Sidewalk
import sqlite3
import struct

def parse_linestring(blob):
    flags = blob[3]
    offset = 8 + {0:0, 1:32, 2:48, 3:48, 4:64}[(flags >> 1) & 7]
    wkb_endian = '<' if blob[offset] == 1 else '>'
    geom_type = struct.unpack(f"{wkb_endian}I", blob[offset+1:offset+5])[0] % 1000
    points = []
    if geom_type == 2: # LineString
        num_pts = struct.unpack(f"{wkb_endian}I", blob[offset+5:offset+9])[0]
        cur_offset = offset + 9
        for _ in range(num_pts):
            x, y = struct.unpack(f"{wkb_endian}2d", blob[cur_offset:cur_offset+16])
            points.append((x, y))
            cur_offset += 16
    elif geom_type == 5: # MultiLineString
        num_lines = struct.unpack(f"{wkb_endian}I", blob[offset+5:offset+9])[0]
        cur_offset = offset + 9
        for _ in range(num_lines):
            sub_num_pts = struct.unpack(f"{wkb_endian}I", blob[cur_offset+5:cur_offset+9])[0]
            cur_offset += 9
            for _ in range(sub_num_pts):
                x, y = struct.unpack(f"{wkb_endian}2d", blob[cur_offset:cur_offset+16])
                points.append((x, y))
                cur_offset += 16
    return points[len(points)//2] if points else None

conn = sqlite3.connect("MapData/Sidewalk_476366411193412316.gpkg")
cur = conn.cursor()
rows = cur.execute("SELECT FacilityID, LocationDescription, StreetSegment, Material, SHAPE FROM Sidewalk LIMIT 5").fetchall()
print("Parsed Sidewalk coordinates (EPSG 2270 -> WGS84):")
for r in rows:
    pt = parse_linestring(r[4])
    if pt:
        lat, lng = oregon_south_to_wgs84(pt[0], pt[1])
        print(f"  {r[0]}: {r[1]} ({r[2]}, Mat: {r[3]}) -> Lat: {lat:.6f}, Lng: {lng:.6f}")
conn.close()
