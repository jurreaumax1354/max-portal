"""Synthetic isolation tests: no Wrangler, credentials or cloud access."""
from pathlib import Path
import runpy
import tomllib
import unittest
from uuid import NAMESPACE_URL, uuid5

ROOT = Path(__file__).resolve().parents[1]
blockers = runpy.run_path(str(ROOT / "scripts/check-portal-staging.py"))["blockers"]


def manifest(suffix=""):
    return tomllib.loads((ROOT / f"wrangler{suffix}.toml").read_text(encoding="utf-8"))


def config(name, db):
    return {"name": name, "d1_databases": [{
        "binding": "DB", "database_id": str(uuid5(NAMESPACE_URL, db)), "database_name": db}]}


class PortalIsolation(unittest.TestCase):
    def setUp(self):
        self.stage = config("portal-test", "private-test")
        self.stage.update(vars={"ENV": "production", "ENVIRONMENT": "staging"},
                          workers_dev=False, preview_urls=False, routes=[])
        self.portal = dict(config("portal", "private"), main="apps/worker/src/index.ts", env={"staging": self.stage})
        self.store = config("shop-test", "public-test")
        self.store["services"] = [{"binding": "SPORTS_API", "service": "portal-test"}]
        self.market = dict(config("shop", "public"), env={"staging": self.store})
        self.peer = config("executor", "private")

    def issues(self):
        return list(blockers(self.portal, self.market, self.peer))

    def test_excludes_production_and_store_data(self):
        self.assertFalse(self.issues())
        staging_db = self.stage["d1_databases"][0]
        for other in (self.portal, self.market, self.store, self.peer):
            staging_db["database_id"] = other["d1_databases"][0]["database_id"].upper()
            self.assertIn("Portal staging DB database_id must not reuse a production or Marketplace database.",
                          self.issues())

    def test_cross_environment_telemetry(self):
        self.store["services"] = [{"binding": "SPORTS_API", "service": "portal"}]
        self.assertTrue(self.issues())
        self.store["services"][0]["service"] = "portal-test"
        self.assertFalse(self.issues())
        self.store["services"][0]["environment"] = "production"
        self.assertTrue(self.issues())

    def test_missing_env_or_database_fails_closed(self):
        del self.portal["env"]["staging"]
        self.assertTrue(any("ENVIRONMENT=staging" in issue for issue in self.issues()))
        self.portal["env"]["staging"] = self.stage
        for field in ("database_id", "database_name"):
            db = self.stage["d1_databases"][0]
            value = db.pop(field)
            self.assertTrue(any(field in issue for issue in self.issues()))
            db[field] = value

    def test_repo_staging_has_one_provisioning_blocker(self):
        portal, market, executor = manifest(), manifest(".marketplace"), manifest(".project-icv")
        self.assertEqual(list(blockers(portal, market, executor)), [
            "Portal staging DB needs a provisioned database_id; placeholders cannot pass."
        ])
        portal["env"]["staging"]["d1_databases"][0]["database_id"] = config("fixture", "isolated")[
            "d1_databases"][0]["database_id"]
        self.assertFalse(list(blockers(portal, market, executor)))

    def test_production_service_boundary(self):
        portal, market = manifest(), manifest(".marketplace")
        self.assertEqual(portal["name"], "max-portal")
        self.assertEqual(market["services"], [{"binding": "SPORTS_API", "service": portal["name"]}])
        self.assertEqual(portal["vars"]["ENVIRONMENT"], "production")
        self.assertEqual(market["vars"]["ENVIRONMENT"], "production")

    def test_copying_marketplace_binding_into_portal_is_rejected(self):
        portal, market, executor = manifest(), manifest(".marketplace"), manifest(".project-icv")
        portal["env"]["staging"]["d1_databases"] = market["env"]["staging"]["d1_databases"]
        self.assertIn("Portal staging DB database_id must not reuse a production or Marketplace database.",
                      list(blockers(portal, market, executor)))

    def test_marketplace_staging_requires_dedicated_db_even_with_correct_service(self):
        self.store["d1_databases"] = []
        self.assertIn("Marketplace staging needs its own complete DB binding.", self.issues())
        self.store["d1_databases"] = config("shop-test", "isolated")["d1_databases"]
        for key in ("database_id", "preview_database_id"):
            db = self.store["d1_databases"][0]
            previous = db.get(key)
            db[key] = self.portal["d1_databases"][0]["database_id"]
            self.assertIn(f"Marketplace staging {key} must identify a distinct non-production database.",
                          self.issues())
            if previous is None:
                del db[key]
            else:
                db[key] = previous
        self.assertFalse(self.issues())

    def test_separate_executor_receipts(self):
        self.stage["services"] = [{"binding": "PROJECT_ICV_EXECUTOR", "service": "executor-test"}]
        self.assertTrue(self.issues())
        self.peer["env"] = {"staging": config("executor-test", "other")}
        self.assertTrue(self.issues())
        self.peer["env"]["staging"] = config("executor-test", "private-test")
        self.assertFalse(self.issues())

    def test_rejects_duplicate_database_and_automatic_schedule(self):
        self.stage["d1_databases"] *= 2
        self.assertTrue(self.issues())
        self.stage["d1_databases"].pop()
        self.stage["triggers"] = {"crons": ["* * * * *"]}
        self.assertTrue(self.issues())

    def test_initial_inspection_is_inert(self):
        for settings in ({}, {"ENVIRONMENT": "development"},
                         {"ENV": "production", "ENVIRONMENT": "staging", "PROJECT_ICV_ALLOW_BILLABLE_PROVIDER": "true"}):
            self.stage["vars"] = settings
            self.assertTrue(self.issues())
