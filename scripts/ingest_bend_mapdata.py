import sqlite3
import math
import struct
import json
import os
import sys
import re
import argparse
import urllib.request
import urllib.parse

# ---------------------------------------------------------------------------
# Coordinate Projections
# ---------------------------------------------------------------------------

def oregon_south_to_wgs84(x_ft, y_ft):
    """Converts EPSG:2270 (Oregon State Plane South, Intl Feet) to WGS84 (Lat, Lng)"""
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
    """Converts EPSG:3857 (Web Mercator) to WGS84 (Lat, Lng)"""
    lng = (x / 20037508.34) * 180
    lat = (y / 20037508.34) * 180
    lat = 180 / math.pi * (2 * math.atan(math.exp(lat * math.pi / 180)) - math.pi / 2)
    return round(lat, 6), round(lng, 6)

def calculate_bearing(p1, p2):
    """Calculates compass bearing (0-360 deg) between two coordinates"""
    lat1, lon1 = math.radians(p1[0]), math.radians(p1[1])
    lat2, lon2 = math.radians(p2[0]), math.radians(p2[1])
    dlon = lon2 - lon1
    y = math.sin(dlon) * math.cos(lat2)
    x = math.cos(lat1) * math.sin(lat2) - math.sin(lat1) * math.cos(lat2) * math.cos(dlon)
    bearing = math.degrees(math.atan2(y, x))
    return round((bearing + 360) % 360, 1)

# ---------------------------------------------------------------------------
# WKB Geometry Parsers
# ---------------------------------------------------------------------------

def parse_linestring_pts(blob):
    if not blob or len(blob) < 8: return []
    flags = blob[3]
    offset = 8 + {0:0, 1:32, 2:48, 3:48, 4:64}[(flags >> 1) & 7]
    if len(blob) < offset + 5: return []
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
    return points

def parse_point_coords(blob):
    if not blob or len(blob) < 8: return None
    flags = blob[3]
    offset = 8 + {0:0, 1:32, 2:48, 3:48, 4:64}[(flags >> 1) & 7]
    if len(blob) < offset + 21: return None
    wkb_endian = '<' if blob[offset] == 1 else '>'
    geom_type = struct.unpack(f"{wkb_endian}I", blob[offset+1:offset+5])[0] % 1000
    if geom_type == 1:
        return struct.unpack(f"{wkb_endian}2d", blob[offset+5:offset+21])
    return None

# ---------------------------------------------------------------------------
# Street & Intersection Resolver
# ---------------------------------------------------------------------------

def format_street(name):
    if not name:
        return ""
    name = name.strip()
    if name.upper() in ("PRIVATE", "NONE", "UNKNOWN", ""):
        return ""
    words = name.split()
    out = []
    for w in words:
        if re.match(r'^\d+(ST|ND|RD|TH)$', w.upper()):
            out.append(w.lower())
        elif w.upper() in ('NE', 'NW', 'SE', 'SW'):
            out.append(w.upper())
        else:
            out.append(w.capitalize())
    return " ".join(out)

def build_street_index():
    """Builds prefix dictionary and spatial curb ramp index from sCurbRamps"""
    prefix_to_name = {}
    ramp_points = []

    curb_path = "MapData/sCurbRamps_-2761074221624522230.gpkg"
    if not os.path.exists(curb_path):
        return prefix_to_name, ramp_points

    conn = sqlite3.connect(curb_path)
    rows = conn.execute("SELECT StreetSegment, Mainstreet, Crosstreet, SHAPE FROM Curb_Ramps").fetchall()
    for seg, main, cross, shape in rows:
        m_clean = format_street(main)
        c_clean = format_street(cross)
        if seg:
            seg = seg.strip()
            prefix = re.sub(r'\d+$', '', seg).strip().upper()
            m_cmp = re.sub(r'[^A-Z0-9]', '', (main or '').upper())
            c_cmp = re.sub(r'[^A-Z0-9]', '', (cross or '').upper())
            if prefix and m_clean and (prefix in m_cmp or m_cmp.startswith(prefix[:4])):
                prefix_to_name[prefix] = m_clean
            elif prefix and c_clean and (prefix in c_cmp or c_cmp.startswith(prefix[:4])):
                prefix_to_name[prefix] = c_clean

        pt = parse_point_coords(shape)
        if pt and (m_clean or c_clean):
            lat, lng = web_mercator_to_wgs84(pt[0], pt[1])
            ramp_points.append((lat, lng, m_clean, c_clean))

    conn.close()
    return prefix_to_name, ramp_points

def find_nearest_intersection(lat, lng, ramp_points, max_dist_m=150):
    max_deg = max_dist_m / 111000.0
    best = None
    best_d2 = max_deg ** 2
    for rlat, rlng, main, cross in ramp_points:
        d2 = (lat - rlat) ** 2 + (lng - rlng) ** 2
        if d2 < best_d2:
            best_d2 = d2
            best = (main, cross)
    return best

def resolve_street_and_cross(raw_code, raw_desc, lat, lng, prefix_to_name, ramp_points):
    """Returns (street_name, cross_street_or_intersection_tuple) with zero cryptic GIS codes."""
    street_name = None

    # 1. Check if LocationDescription is already a real readable trail/park name
    if raw_desc:
        desc_clean = re.sub(r'^(Along|Crosses)\s+', '', raw_desc.strip(), flags=re.IGNORECASE).strip()
        if (
            desc_clean
            and desc_clean.upper() not in ("PRIVATE", "NONE", "STATE", "UNKNOWN")
            and not re.search(r'\d{2,}$', desc_clean)
            and not desc_clean.isupper()
        ):
            street_name = desc_clean

    # 2. Try segment prefix lookup
    if not street_name:
        candidate = (raw_code or "").strip()
        if not candidate and raw_desc:
            candidate = re.sub(r'^(Along|Crosses)\s+', '', raw_desc.strip(), flags=re.IGNORECASE).strip()
        if candidate and candidate.upper() not in ("PRIVATE", "NONE", "STATE", "UNKNOWN"):
            prefix = re.sub(r'\d+$', '', candidate).strip().upper()
            if prefix in prefix_to_name:
                street_name = prefix_to_name[prefix]

    # 3. Spatial lookup for nearest intersection
    nearest = find_nearest_intersection(lat, lng, ramp_points)
    return street_name, nearest

def format_sidewalk_location(street, nearest):
    if street and nearest:
        main, cross = nearest
        other = cross if main and street.lower() == main.lower() else main
        if other and other.lower() != street.lower():
            return f"along {street} near {other}"
    if street:
        return f"along {street}"
    if nearest:
        main, cross = nearest
        if main and cross:
            return f"near {main} & {cross}"
        if main or cross:
            return f"along {main or cross}"
    return "at this location"

def format_crosswalk_location(street, nearest):
    if street and nearest:
        main, cross = nearest
        other = cross if main and street.lower() == main.lower() else main
        if other and other.lower() != street.lower():
            return f"across {street} at {other}"
    if street:
        return f"across {street}"
    if nearest:
        main, cross = nearest
        if main and cross:
            return f"at {main} & {cross}"
        if main or cross:
            return f"across {main or cross}"
    return "at this intersection"

# ---------------------------------------------------------------------------
# Load Environment Variables from .env.local
# ---------------------------------------------------------------------------

def get_env_credentials():
    env_file = ".env.local"
    creds = {}
    if os.path.exists(env_file):
        with open(env_file, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    k, v = line.split("=", 1)
                    creds[k.strip()] = v.strip().strip("'").strip('"')
    url = creds.get("SUPABASE_URL") or creds.get("NEXT_PUBLIC_SUPABASE_URL")
    key = creds.get("SUPABASE_SECRET_KEY") or creds.get("SUPABASE_PUBLISHABLE_KEY") or creds.get("NEXT_PUBLIC_SUPABASE_ANON_KEY")
    return url, key

# ---------------------------------------------------------------------------
# Main Extractor
# ---------------------------------------------------------------------------

def extract_bend_questions(limit_per_category=10):
    prefix_to_name, ramp_points = build_street_index()
    print(f"Loaded {len(prefix_to_name)} street prefixes and {len(ramp_points)} curb ramp reference points.")

    all_questions = []

    # 1. Sidewalk Surface Materials
    sidewalk_path = "MapData/Sidewalk_476366411193412316.gpkg"
    if os.path.exists(sidewalk_path):
        conn = sqlite3.connect(sidewalk_path)
        rows = conn.execute("""
            SELECT FacilityID, LocationDescription, StreetSegment, SHAPE
            FROM Sidewalk
            WHERE SWStatus = 'PRESENT' AND (Material IS NULL OR Material = '' OR UPPER(Material) IN ('OTHER', 'UNKNOWN'))
            LIMIT ?
        """, (limit_per_category * 2,)).fetchall()
        added = 0
        for r in rows:
            if added >= limit_per_category:
                break
            pts = parse_linestring_pts(r[3])
            if pts:
                mid_pt = pts[len(pts) // 2]
                lat, lng = oregon_south_to_wgs84(mid_pt[0], mid_pt[1])
                heading = 0.0
                if len(pts) >= 2:
                    p1 = oregon_south_to_wgs84(pts[0][0], pts[0][1])
                    p2 = oregon_south_to_wgs84(pts[-1][0], pts[-1][1])
                    heading = calculate_bearing(p1, p2)

                street, nearest = resolve_street_and_cross(r[2], r[1], lat, lng, prefix_to_name, ramp_points)
                if not street and not nearest:
                    continue
                loc_phrase = format_sidewalk_location(street, nearest)
                all_questions.append({
                    "category": "sidewalk_surface",
                    "question": f"What is the surface material of the sidewalk {loc_phrase}?",
                    "question_type": "multi",
                    "options": ["Concrete", "Asphalt", "Brick / Pavers", "Gravel / Dirt", "No Sidewalk Visible"],
                    "lat": lat,
                    "lng": lng,
                    "heading": heading,
                    "pitch": -8.0,
                    "osm_id": f"sidewalk_surface:{r[0]}",
                    "verified": False
                })
                added += 1
        conn.close()

    # 2. Crosswalk Signals & APS
    crosswalk_path = "MapData/Crosswalks_4529752608002276516.gpkg"
    if os.path.exists(crosswalk_path):
        conn = sqlite3.connect(crosswalk_path)
        rows = conn.execute("""
            SELECT FacilityID, LocationDescription, RoadCrossed, SHAPE
            FROM Crosswalk
            WHERE Signalized IS NULL AND Signed IS NULL
            LIMIT ?
        """, (limit_per_category * 2,)).fetchall()
        added = 0
        for r in rows:
            if added >= limit_per_category:
                break
            pts = parse_linestring_pts(r[3])
            if pts:
                mid_pt = pts[len(pts) // 2]
                lat, lng = web_mercator_to_wgs84(mid_pt[0], mid_pt[1])
                heading = 0.0
                if len(pts) >= 2:
                    p1 = web_mercator_to_wgs84(pts[0][0], pts[0][1])
                    p2 = web_mercator_to_wgs84(pts[-1][0], pts[-1][1])
                    heading = calculate_bearing(p1, p2)

                street, nearest = resolve_street_and_cross(r[2], r[1], lat, lng, prefix_to_name, ramp_points)
                if not street and not nearest:
                    continue
                loc_phrase = format_crosswalk_location(street, nearest)
                all_questions.append({
                    "category": "crosswalk_signal",
                    "question": f"Is there an Accessible Pedestrian Signal (APS) or push button at this crosswalk {loc_phrase}?",
                    "question_type": "bool",
                    "options": ["Yes", "No"],
                    "lat": lat,
                    "lng": lng,
                    "heading": heading,
                    "pitch": -2.0,
                    "osm_id": f"crosswalk_signal:{r[0]}",
                    "verified": False
                })
                added += 1
        conn.close()

    # 3. Curb Ramps (Pending ADA Compliance)
    curb_path = "MapData/sCurbRamps_-2761074221624522230.gpkg"
    if os.path.exists(curb_path):
        conn = sqlite3.connect(curb_path)
        rows = conn.execute("""
            SELECT FacilityID, LocationDescription, Mainstreet, Crosstreet, Direction, SHAPE
            FROM Curb_Ramps
            WHERE Compliant = 'PEN'
            LIMIT ?
        """, (limit_per_category * 2,)).fetchall()
        added = 0
        for r in rows:
            if added >= limit_per_category:
                break
            pt = parse_point_coords(r[5])
            if pt:
                lat, lng = web_mercator_to_wgs84(pt[0], pt[1])
                m = format_street(r[2])
                c = format_street(r[3])
                if m and c:
                    inter = f"{m} & {c}"
                elif m or c:
                    inter = m or c
                else:
                    continue
                dir_str = f" ({r[4].upper()} corner)" if r[4] and r[4].strip() else ""
                all_questions.append({
                    "category": "curb_ramp_ada",
                    "question": f"Does this curb ramp at {inter}{dir_str} have yellow tactile bump tiles?",
                    "question_type": "bool",
                    "options": ["Yes", "No"],
                    "lat": lat,
                    "lng": lng,
                    "heading": 45.0,
                    "pitch": -15.0,
                    "osm_id": f"curb_ramp_ada:{r[0]}",
                    "verified": False
                })
                added += 1
        conn.close()

    # 4. Crosswalk Markings
    if os.path.exists(crosswalk_path):
        conn = sqlite3.connect(crosswalk_path)
        rows = conn.execute("""
            SELECT FacilityID, LocationDescription, RoadCrossed, SHAPE
            FROM Crosswalk
            WHERE CrosswalkType = 'unmarked'
            LIMIT ?
        """, (limit_per_category * 2,)).fetchall()
        added = 0
        for r in rows:
            if added >= limit_per_category:
                break
            pts = parse_linestring_pts(r[3])
            if pts:
                mid_pt = pts[len(pts) // 2]
                lat, lng = web_mercator_to_wgs84(mid_pt[0], mid_pt[1])
                heading = 0.0
                if len(pts) >= 2:
                    p1 = web_mercator_to_wgs84(pts[0][0], pts[0][1])
                    p2 = web_mercator_to_wgs84(pts[-1][0], pts[-1][1])
                    heading = calculate_bearing(p1, p2)

                street, nearest = resolve_street_and_cross(r[2], r[1], lat, lng, prefix_to_name, ramp_points)
                if not street and not nearest:
                    continue
                loc_phrase = format_crosswalk_location(street, nearest)
                all_questions.append({
                    "category": "crosswalk_marking",
                    "question": f"Are there painted crosswalk markings on the pavement {loc_phrase}?",
                    "question_type": "multi",
                    "options": ["Continental (zebra stripes)", "Standard (parallel lines)", "Ladder", "No painted markings"],
                    "lat": lat,
                    "lng": lng,
                    "heading": heading,
                    "pitch": -5.0,
                    "osm_id": f"crosswalk_marking:{r[0]}",
                    "verified": False
                })
                added += 1
        conn.close()

    # 5. Sidewalk Width (Disabled by default feature flag)
    if os.path.exists(sidewalk_path):
        conn = sqlite3.connect(sidewalk_path)
        rows = conn.execute("""
            SELECT FacilityID, LocationDescription, StreetSegment, SHAPE
            FROM Sidewalk
            WHERE SWStatus = 'PRESENT' AND (SWWidth IS NULL OR SWWidth = '' OR SWWidth = 'UNKNOWN')
            LIMIT ?
        """, (limit_per_category * 2,)).fetchall()
        added = 0
        for r in rows:
            if added >= limit_per_category:
                break
            pts = parse_linestring_pts(r[3])
            if pts:
                mid_pt = pts[len(pts) // 2]
                lat, lng = oregon_south_to_wgs84(mid_pt[0], mid_pt[1])
                heading = 0.0
                if len(pts) >= 2:
                    p1 = oregon_south_to_wgs84(pts[0][0], pts[0][1])
                    p2 = oregon_south_to_wgs84(pts[-1][0], pts[-1][1])
                    heading = calculate_bearing(p1, p2)

                street, nearest = resolve_street_and_cross(r[2], r[1], lat, lng, prefix_to_name, ramp_points)
                if not street and not nearest:
                    continue
                loc_phrase = format_sidewalk_location(street, nearest)
                all_questions.append({
                    "category": "sidewalk_width",
                    "question": f"Is this sidewalk {loc_phrase} at least 5 feet wide for wheelchair accessibility?",
                    "question_type": "bool",
                    "options": ["Yes (>= 5 ft)", "No (< 5 ft)"],
                    "lat": lat,
                    "lng": lng,
                    "heading": heading,
                    "pitch": -10.0,
                    "osm_id": f"sidewalk_width:{r[0]}",
                    "verified": False
                })
                added += 1
        conn.close()

    return all_questions

# ---------------------------------------------------------------------------
# CLI Execution
# ---------------------------------------------------------------------------

def delete_old_bend_questions(url, headers):
    prefixes = [
        "sidewalk_surface:*",
        "crosswalk_signal:*",
        "curb_ramp_ada:*",
        "crosswalk_marking:*",
        "sidewalk_width:*",
    ]
    for pattern in prefixes:
        q = urllib.parse.quote(pattern, safe=":*")
        req = urllib.request.Request(
            f"{url}/rest/v1/questions?osm_id=like.{q}",
            headers=headers,
            method="DELETE"
        )
        try:
            with urllib.request.urlopen(req):
                pass
        except urllib.error.HTTPError as e:
            print(f"Warning deleting {pattern}: {e.code} {e.read().decode('utf-8')}")

def main():
    parser = argparse.ArgumentParser(description="Ingest City of Bend GIS data into Supabase questions.")
    parser.add_argument("--limit", type=int, default=10, help="Number of questions per category")
    parser.add_argument("--dry-run", action="store_true", help="Print extracted questions without writing to Supabase")
    parser.add_argument("--replace", action="store_true", help="Delete previously seeded Bend GIS questions before inserting")
    args = parser.parse_args()

    print(f"Extracting up to {args.limit} questions per category from MapData/...")
    questions = extract_bend_questions(limit_per_category=args.limit)
    print(f"Total extracted questions: {len(questions)}")

    counts = {}
    for q in questions:
        counts[q['category']] = counts.get(q['category'], 0) + 1
    for cat, cnt in counts.items():
        print(f"  - {cat}: {cnt} questions")

    if args.dry_run:
        print("\n[DRY RUN MODE] Sample extracted questions:")
        for q in questions[:10]:
            print(f"\n  Category: {q['category']}")
            print(f"  Question: {q['question']}")
            print(f"  Options:  {q['options']}")
            print(f"  Coords:   Lat {q['lat']}, Lng {q['lng']} (Heading: {q['heading']} deg)")
            print(f"  ID:       {q['osm_id']}")
        return

    url, key = get_env_credentials()
    if not url or not key:
        print("ERROR: SUPABASE_URL or API key not found in .env.local")
        sys.exit(1)

    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {key}",
        "apikey": key,
        "Prefer": "return=representation"
    }

    if args.replace:
        print("\nRemoving old Bend GIS seeded questions...")
        delete_old_bend_questions(url, headers)

    print(f"Seeding {len(questions)} questions into Supabase at {url}...")
    req = urllib.request.Request(
        f"{url}/rest/v1/questions",
        data=json.dumps(questions).encode("utf-8"),
        headers=headers,
        method="POST"
    )

    try:
        with urllib.request.urlopen(req) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            print(f"SUCCESS: Successfully inserted {len(data)} questions into Supabase!")
    except urllib.error.HTTPError as e:
        err_msg = e.read().decode("utf-8")
        if "category" in err_msg:
            questions_compat = [{k: v for k, v in q.items() if k != "category"} for q in questions]
            req2 = urllib.request.Request(
                f"{url}/rest/v1/questions",
                data=json.dumps(questions_compat).encode("utf-8"),
                headers=headers,
                method="POST"
            )
            with urllib.request.urlopen(req2) as resp2:
                data = json.loads(resp2.read().decode("utf-8"))
                print(f"SUCCESS: Successfully inserted {len(data)} questions into Supabase!")
        else:
            print(f"HTTP Error {e.code}: {err_msg}")
            sys.exit(1)

if __name__ == "__main__":
    main()
