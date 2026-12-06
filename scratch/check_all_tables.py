import sqlite3

for f in ['Sidewalk_476366411193412316.gpkg', 'Crosswalks_4529752608002276516.gpkg', 'sCurbRamps_-2761074221624522230.gpkg']:
    conn = sqlite3.connect(f'MapData/{f}')
    tables = [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()]
    print(f, "->", tables)
    conn.close()
