import sqlite3

conn = sqlite3.connect("MapData/sCurbRamps_-2761074221624522230.gpkg")
cur = conn.cursor()
rows = cur.execute("""
    SELECT StreetSegment, Mainstreet, Crosstreet, LocationDescription 
    FROM Curb_Ramps 
    WHERE StreetSegment IS NOT NULL AND StreetSegment != ''
    LIMIT 20
""").fetchall()

for r in rows:
    print(r)
conn.close()
