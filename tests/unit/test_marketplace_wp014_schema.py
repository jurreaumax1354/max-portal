"""Small verifier fixtures; no application database or migration script."""
from pathlib import Path
import runpy
import sqlite3
import tempfile
import unittest

verify = runpy.run_path(str(Path(__file__).resolve().parents[2] / "scripts/verify-marketplace-schema.py"))["verify"]


class SchemaTest(unittest.TestCase):
    def test_snapshot_outcomes_and_read_only_behavior(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for name, constraint, history in [
                ("reference", "CHECK (amount > 0)", "0001"),
                ("matching", "CHECK (amount > 0)", "0001"),
                ("changed", "CHECK (amount >= 0)", "0001"),
                ("wrong_history", "CHECK (amount > 0)", "0002"),
                ("no_history", "CHECK (amount > 0)", None),
            ]:
                db = sqlite3.connect(root / name)
                with db:
                    db.execute(f"CREATE TABLE checkout_sessions(id INTEGER PRIMARY KEY, amount INTEGER NOT NULL {constraint})")
                    db.execute("CREATE UNIQUE INDEX idx ON checkout_sessions(amount)")
                    if history:
                        db.execute("CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY, name TEXT NOT NULL)")
                        db.execute("INSERT INTO d1_migrations VALUES(1,?)", (history,))
                db.close()
            for filename, status in [
                ("matching", "PASS"), ("changed", "FAIL"), ("wrong_history", "FAIL"),
                ("no_history", "FAIL"), ("missing", "UNAVAILABLE"), ("reference", "UNAVAILABLE"),
            ]:
                with self.subTest(filename=filename):
                    before = {p.name: p.read_bytes() for p in root.iterdir()}
                    result = verify(root / filename, root / "reference", "adapter", "0001")
                    self.assertEqual(result["status"], status)
                    if filename == "no_history":
                        self.assertEqual(result["checks"]["migration_history"]["status"], "NOT_CHECKED")
                    self.assertEqual({p.name: p.read_bytes() for p in root.iterdir()}, before)
            self.assertEqual(verify(root / "matching", root / "reference", "adapter", "unapproved")["status"], "PARTIAL")
            self.assertEqual(verify(root / "matching", root / "reference", "marketplace", "0001")["status"], "UNAVAILABLE")
