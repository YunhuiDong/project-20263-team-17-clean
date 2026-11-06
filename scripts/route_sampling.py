"""Budget-safe representative selection for stored shortest-distance paths.

Keep a minimum-cost path for each supported signal-wait setting before spatial
sampling. A minimum covers every nonempty budget in that setting. This does not
re-route paths for waiting and does not claim spatial or population sampling.
"""


def representative_catchments(caught, limit=20, waits=(0, 15, 30)):
    if limit < len(set(waits)):
        raise ValueError('The limit must allow a minimum for every wait setting')
    ordered = sorted(caught, key=lambda row: (row[0]['tractId'], row[0]['id']))
    if len(ordered) <= limit:
        return ordered
    selected = {}
    for wait in waits:
        row = min(ordered, key=lambda r: (r[1] / 80 + r[2] * wait / 60, r[0]['id']))
        selected[row[0]['id']] = row
    # Fill remaining places across the available geography without discarding minima.
    remaining = [r for r in ordered if r[0]['id'] not in selected]
    slots = limit - len(selected)
    for j in range(slots):
        index = round(j * (len(remaining) - 1) / max(1, slots - 1))
        row = remaining[index]
        selected[row[0]['id']] = row
    return list(selected.values())
