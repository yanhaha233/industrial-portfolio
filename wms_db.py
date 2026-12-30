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


def create_inbound_task(conn: sqlite3.Connection, task_id: str, pallet_id: str, target_code: str) -> bool:
    try:
        with conn:
            locations_sql = (
                "UPDATE locations "
                "SET reserved_by = ? "
                "WHERE code = ? "
                "AND locked = 0 "
                "AND pallet_id IS NULL "
                "AND reserved_by IS NULL"
            )

            locations_cursor = conn.execute(locations_sql, (task_id, target_code))

            if locations_cursor.rowcount != 1:
                return False
            inbound_tasks_sql = (
                "INSERT INTO inbound_tasks "
                "(task_id,pallet_id,target_code,status) "
                "VALUES "
                "(?,?,?,'PENDING') "
            )
            inbound_tasks_cursor = conn.execute(inbound_tasks_sql, (task_id, pallet_id, target_code))
            if inbound_tasks_cursor.rowcount == 1:
                return True

            conn.rollback()
            return False

    except sqlite3.IntegrityError:
        return False
