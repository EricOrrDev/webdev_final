import sqlite3
import re

# Build a mapping from prefix to full name
conn = sqlite3.connect("MapData/sCurbRamps_-2761074221624522230.gpkg")
cur = conn.cursor()
rows = cur.execute("""
    SELECT StreetSegment, Mainstreet, Crosstreet
    FROM Curb_Ramps 
    WHERE StreetSegment IS NOT NULL AND StreetSegment != ''
""").fetchall()

segment_to_name = {}
prefix_to_name = {}

for seg, main, cross in rows:
    seg = seg.strip()
    prefix = re.sub(r'\d+$', '', seg).strip()
    
    # Check if main or cross matches prefix
    m_clean = re.sub(r'[^A-Z0-9]', '', (main or '').upper())
    c_clean = re.sub(r'[^A-Z0-9]', '', (cross or '').upper())
    
    # If prefix matches main or cross
    if prefix in m_clean or m_clean.startswith(prefix[:4]):
        segment_to_name[seg] = main
        prefix_to_name[prefix] = main
    elif prefix in c_clean or c_clean.startswith(prefix[:4]):
        segment_to_name[seg] = cross
        prefix_to_name[prefix] = cross
    else:
        # If no direct match, store mainstreet
        if prefix not in prefix_to_name:
            prefix_to_name[prefix] = main

print(f"Mapped {len(prefix_to_name)} street prefixes from curb ramps!")

# Test against sample Sidewalk segments
test_segments = ['CLIFFD010', 'BUTLMK180', 'NEFFRD060', 'PURCEL090', 'BROOKW055', 'LEMHIP090', 'SHIELD010', 'MTWASH114', 'FAIRFI090', 'ARIZON020', 'DESERT020', 'TALUSP008']

for seg in test_segments:
    pref = re.sub(r'\d+$', '', seg).strip()
    name = prefix_to_name.get(pref)
    print(f"  {seg} (prefix: {pref}) -> {name}")

conn.close()
