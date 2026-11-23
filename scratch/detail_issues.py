import sqlite3

# 1. Sidewalks
conn = sqlite3.connect("MapData/Sidewalk_476366411193412316.gpkg")
cur = conn.cursor()

# Missing material on PRESENT sidewalks
present_missing_mat = cur.execute("""
    SELECT COUNT(*) FROM Sidewalk 
    WHERE SWStatus = 'PRESENT' AND (Material IS NULL OR Material = '' OR UPPER(Material) IN ('OTHER', 'UNKNOWN'))
""").fetchone()[0]

print(f"PRESENT Sidewalks with Missing/Unknown Material: {present_missing_mat} (out of 16,483 present)")

# Group by Street
top_streets_missing_mat = cur.execute("""
    SELECT LocationDescription, COUNT(*) as cnt
    FROM Sidewalk
    WHERE SWStatus = 'PRESENT' AND (Material IS NULL OR Material = '' OR UPPER(Material) IN ('OTHER', 'UNKNOWN'))
    GROUP BY LocationDescription
    ORDER BY cnt DESC
    LIMIT 10
""").fetchall()

print("\nTop 10 Locations with Missing Sidewalk Material:")
for loc, cnt in top_streets_missing_mat:
    print(f"  {loc}: {cnt} segments")

# Missing width on PRESENT sidewalks
missing_width = cur.execute("""
    SELECT COUNT(*) FROM Sidewalk
    WHERE SWStatus = 'PRESENT' AND (SWWidth IS NULL OR SWWidth = '' OR SWWidth = 'UNKNOWN')
""").fetchone()[0]
print(f"\nPRESENT Sidewalks with Missing Width: {missing_width}")

# Missing condition on PRESENT sidewalks
missing_cond = cur.execute("""
    SELECT COUNT(*) FROM Sidewalk
    WHERE SWStatus = 'PRESENT' AND (Condition IS NULL OR TRIM(Condition) = '')
""").fetchone()[0]
print(f"PRESENT Sidewalks with Missing Condition Rating: {missing_cond}")

conn.close()

# 2. Crosswalks
conn = sqlite3.connect("MapData/Crosswalks_4529752608002276516.gpkg")
cur = conn.cursor()

unmarked_cw = cur.execute("SELECT COUNT(*) FROM Crosswalk WHERE CrosswalkType = 'unmarked'").fetchone()[0]
missing_signal = cur.execute("SELECT COUNT(*) FROM Crosswalk WHERE Signalized IS NULL OR Signalized = ''").fetchone()[0]
missing_signed = cur.execute("SELECT COUNT(*) FROM Crosswalk WHERE Signed IS NULL OR Signed = ''").fetchone()[0]

print(f"\nCrosswalks Total: 6602")
print(f"  Unmarked crosswalks (need marking verification): {unmarked_cw}")
print(f"  Missing Signalized status (is there pedestrian signal / APS?): {missing_signal}")
print(f"  Missing Signed status (is there pedestrian crossing sign / RRFB?): {missing_signed}")

top_cw_streets = cur.execute("""
    SELECT RoadCrossed, COUNT(*) as cnt
    FROM Crosswalk
    WHERE Signalized IS NULL OR Signed IS NULL
    GROUP BY RoadCrossed
    ORDER BY cnt DESC
    LIMIT 10
""").fetchall()

print("\nTop 10 Roads Crossed with Missing Crosswalk Signal/Sign Data:")
for road, cnt in top_cw_streets:
    print(f"  {road}: {cnt} crosswalks")

conn.close()

# 3. Curb Ramps
conn = sqlite3.connect("MapData/sCurbRamps_-2761074221624522230.gpkg")
cur = conn.cursor()

pending_curb = cur.execute("SELECT COUNT(*) FROM Curb_Ramps WHERE Compliant = 'PEN'").fetchone()[0]
no_curb = cur.execute("SELECT COUNT(*) FROM Curb_Ramps WHERE Compliant = 'NO'").fetchone()[0]
print(f"\nCurb Ramps Total: 14827")
print(f"  Curb Ramps with 'PEN' (Pending compliance verification): {pending_curb}")
print(f"  Curb Ramps with 'NO' (Non-compliant, needing verification of issue): {no_curb}")

top_curb_intersections = cur.execute("""
    SELECT LocationDescription, COUNT(*) as cnt
    FROM Curb_Ramps
    WHERE Compliant = 'PEN'
    GROUP BY LocationDescription
    ORDER BY cnt DESC
    LIMIT 10
""").fetchall()

print("\nTop 10 Intersections with Curb Ramps Pending Compliance:")
for loc, cnt in top_curb_intersections:
    print(f"  {loc}: {cnt} ramps pending")

conn.close()
