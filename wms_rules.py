def can_put_away(location: dict) -> bool:
    # 判断库位是否允许入库
    locked = location["locked"]
    pallet_id = location["pallet_id"]

    return locked == 0 and pallet_id is None

def available_location_codes(locations: list[dict]) -> list[str]:
    results: list[str] = []
    for loc in locations:
        if can_put_away(loc):
            results.append(loc["code"])

    return results