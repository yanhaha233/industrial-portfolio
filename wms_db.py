import sqlite3


def load_locations(conn: sqlite3.Connection) -> list[dict]:
    results: list[dict] = []

    sql = (
        "SELECT code,locked,pallet_id "
        "FROM locations "
        "ORDER BY code"
    )

    cursor = conn.execute(sql)

    rows = cursor.fetchall()

    for row in rows:
        results.append(dict(row))

    return results
