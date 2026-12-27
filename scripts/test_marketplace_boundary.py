"""Static storage classification with synthetic declarations only."""
import runpy
import unittest
from pathlib import Path

state = runpy.run_path(str(Path(__file__).with_name("marketplace-boundary.py")))["storage_state"]


def profile(identifier):
    return {"d1_databases": [{"database_id": identifier, "binding": "MARKETPLACE_DB",
                              "migrations_dir": "apps/worker/d1/marketplace"}]}


class Boundary(unittest.TestCase):
    def test_bidirectional_and_case_insensitive(self):
        prod = profile("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa")
        stage = profile("A" * 32)
        self.assertEqual(state(prod, [stage]), "shared")
        self.assertEqual(state(stage, [prod]), "shared")
        self.assertEqual(state(prod, [profile("b" * 32)]), "declared")

    def test_unresolved_database_is_not_evidence(self):
        for identifier in ("", "REPLACE", "0" * 32):
            self.assertEqual(state(profile(identifier), []), "missing or mixed")
        self.assertEqual(state(profile("a" * 32), [profile("REPLACE")]), "missing or mixed")


if __name__ == "__main__":
    unittest.main(verbosity=2)
