import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from route_sampling import representative_catchments


class RepresentativeTests(unittest.TestCase):
    def test_nonempty_budgets_have_real_representatives_for_all_wait_settings(self):
        rows = [({'id': str(i), 'tractId': f'{i:04d}'}, 1600 + i, 8) for i in range(90)]
        # Short route is not at an index selected by the previous spatial sample.
        rows[2] = (rows[2][0], 350, 12)
        rows[3] = (rows[3][0], 390, 0)
        chosen = representative_catchments(rows)
        self.assertLessEqual(len(chosen), 20)
        self.assertEqual(len({r[0]['id'] for r in chosen}), len(chosen))
        for wait in (0, 15, 30):
            for budget in (5, 10, 15, 20, 25, 30):
                qualifies = lambda r: r[1] / 80 + r[2] * wait / 60 <= budget
                self.assertEqual(any(map(qualifies, rows)), any(map(qualifies, chosen)))
        self.assertEqual(chosen, representative_catchments(list(reversed(rows))))

    def test_small_and_empty_sets_are_retained(self):
        self.assertEqual(representative_catchments([]), [])
        rows = [({'id': 'a', 'tractId': '1'}, 120, 0)]
        self.assertEqual(representative_catchments(rows), rows)


if __name__ == '__main__':
    unittest.main()
