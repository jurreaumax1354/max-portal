import copy
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch


ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts/check_customer_identity_config.py"
spec = importlib.util.spec_from_file_location("identity_config", SCRIPT)
checker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(checker)


class CustomerIdentityConfigTest(unittest.TestCase):
    def setUp(self):
        self.market = {"vars": {"MARKETPLACE_ORIGIN": "https://store.test"},
                       "services": [{"binding": "CUSTOMER_IDENTITY", "service": "test-identity"}]}
        self.identity = {"name": "test-identity", "vars": {
            "MARKETPLACE_ORIGIN": "https://store.test/", "OIDC_ISSUER": "https://issuer.test",
            "OIDC_CLIENT_ID": "test-client"}}
        self.policy = {"base": ["https://store.test/account"]}

    def test_consistent_templates_are_only_static_success(self):
        self.assertEqual(checker.check(self.market, self.identity, callback_policy=self.policy), [])

    def test_missing_duplicate_and_wrong_binding(self):
        for services in ([], self.market["services"] * 2,
                         [{"binding": "CUSTOMER_IDENTITY", "service": "wrong"}]):
            with self.subTest(services=services):
                market = {**self.market, "services": services}
                self.assertTrue(checker.check(market, self.identity, callback_policy=self.policy))

    def test_callback_mismatch_and_placeholders_are_blocked(self):
        identity = copy.deepcopy(self.identity)
        identity["vars"].update(MARKETPLACE_ORIGIN="https://other.test", OIDC_CLIENT_ID="REPLACE-WITH-CLIENT")
        errors = checker.check(self.market, identity, callback_policy=self.policy)
        self.assertTrue(any("origins do not match" in error for error in errors))
        self.assertTrue(any("OIDC_CLIENT_ID" in error for error in errors))

    def test_named_environment_does_not_inherit_bindings_or_vars(self):
        market = {**self.market, "env": {"staging": {"vars": self.market["vars"]}}}
        policy = {"environments": {"staging": ["https://store.test/account"]}}
        self.assertTrue(any("CUSTOMER_IDENTITY" in e for e in checker.check(market, self.identity, "staging", callback_policy=policy)))
        self.assertTrue(checker.check(market, self.identity, "missing", callback_policy=self.policy))

    def test_invalid_origins_and_explicit_service_environment(self):
        for value in ("http://store.test", "https://store.test/account", "https://store.test?x=1", "https://user:pass@store.test", "https://store.test:bad", "https://[broken", "https://store.test\\evil"):
            with self.subTest(value=value):
                identity = copy.deepcopy(self.identity)
                identity["vars"]["MARKETPLACE_ORIGIN"] = value
                self.assertTrue(checker.check(self.market, identity, callback_policy=self.policy))
        market = copy.deepcopy(self.market)
        market["services"][0]["environment"] = "staging"
        self.assertTrue(any("manually" in e for e in checker.check(market, self.identity, callback_policy=self.policy)))

    def test_policy_is_required_and_cannot_be_borrowed_from_another_environment(self):
        self.assertTrue(any("explicit callback allowlist" in e for e in checker.check(self.market, self.identity)))
        staging = {"env": {"staging": self.market}}
        errors = checker.check(staging, self.identity, "staging", callback_policy={"base": self.policy["base"]})
        self.assertTrue(any("explicit callback allowlist" in e for e in errors))
        unexpected = {**self.policy, "environments": {"stagng": ["https://store.test/account"]}}
        self.assertTrue(any("absent from" in e for e in checker.check(self.market, self.identity, callback_policy=unexpected)))

    def test_named_base_environment_has_its_own_policy(self):
        market = {**self.market, "env": {"base": self.market}}
        self.assertTrue(any("explicit callback allowlist" in e for e in checker.check(market, self.identity, "base", callback_policy=self.policy)))
        policy = {"environments": {"base": ["https://store.test/account"]}}
        self.assertEqual(checker.check(market, self.identity, "base", callback_policy=policy), [])

    def test_staging_uses_its_own_binding_origin_and_policy(self):
        staging = copy.deepcopy(self.market)
        staging["vars"]["MARKETPLACE_ORIGIN"] = "https://stage.test"
        market = {**self.market, "env": {"staging": staging}}
        identity = copy.deepcopy(self.identity)
        identity["vars"]["MARKETPLACE_ORIGIN"] = "https://stage.test"
        policy = {**self.policy, "environments": {"staging": ["https://stage.test/account"]}}
        self.assertEqual(checker.check(market, identity, "staging", callback_policy=policy), [])
        self.assertTrue(checker.check(market, identity, callback_policy=policy))

    def test_unexpected_or_invalid_callbacks_are_blocked(self):
        for callbacks in (["https://other.test/account"], ["https://store.test/other"],
                          ["https://store.test/account"] * 2, [{"unexpected": "value"}]):
            with self.subTest(callbacks=callbacks):
                errors = checker.check(self.market, self.identity, callback_policy={"base": callbacks})
                self.assertTrue(any("allowlist" in error for error in errors))
        for policy in ({**self.policy, "unexpected": []}, {**self.policy, "environments": []}):
            self.assertTrue(any("allowlist" in e for e in checker.check(self.market, self.identity, callback_policy=policy)))

    def test_cors_is_separate_and_matches_the_workers_effective_allowlist(self):
        for value in ("", "https://different.test", "https://store.test/"):
            with self.subTest(cors=value):
                market = copy.deepcopy(self.market)
                market["vars"]["ALLOWED_ORIGINS"] = value
                self.assertTrue(any("CORS" in error for error in checker.check(market, self.identity, callback_policy=self.policy)))
        market = copy.deepcopy(self.market)
        market["vars"]["ALLOWED_ORIGINS"] = "https://different.test, https://store.test"
        self.assertEqual(checker.check(market, self.identity, callback_policy=self.policy), [])
        # The Worker falls back to MARKETPLACE_ORIGIN only if ALLOWED_ORIGINS is absent.
        market["vars"] = {"MARKETPLACE_ORIGIN": "https://store.test/"}
        self.assertTrue(any("CORS" in error for error in checker.check(market, self.identity, callback_policy=self.policy)))

    def test_browser_origin_is_canonicalised_like_the_worker(self):
        market = copy.deepcopy(self.market)
        identity = copy.deepcopy(self.identity)
        market["vars"] = {"MARKETPLACE_ORIGIN": "https://STORE.test:443", "ALLOWED_ORIGINS": "https://store.test"}
        identity["vars"]["MARKETPLACE_ORIGIN"] = "https://STORE.test:443"
        policy = {"base": ["https://STORE.test:443/account"]}
        self.assertEqual(checker.check(market, identity, callback_policy=policy), [])

    def test_missing_url_runtime_cannot_pass_validation(self):
        with patch.object(checker, "browser_origin", return_value=None):
            errors = checker.check(self.market, self.identity, callback_policy=self.policy)
        self.assertTrue(any("Could not determine" in error for error in errors))

    def test_cli_detects_actual_toml_discrepancies_without_printing_values(self):
        with tempfile.TemporaryDirectory() as folder:
            market = Path(folder) / "market.toml"
            identity = Path(folder) / "identity.toml"
            policy = Path(folder) / "policy.json"
            market.write_text('[vars]\nMARKETPLACE_ORIGIN="https://store.test"\n')
            identity.write_text('name="test-identity"\n[vars]\nMARKETPLACE_ORIGIN="https://other.test"\nOIDC_ISSUER="https://issuer.test"\nOIDC_CLIENT_ID="test-client"\n')
            policy.write_text(json.dumps(self.policy))
            result = subprocess.run([sys.executable, str(SCRIPT), "--market-config", str(market),
                                     "--identity-config", str(identity), "--callback-allowlist", str(policy)], text=True, capture_output=True)
            self.assertEqual(result.returncode, 1)
            self.assertIn("CUSTOMER_IDENTITY", result.stdout)
            self.assertIn("origins do not match", result.stdout)
            self.assertNotIn("https://", result.stdout)

    def test_cli_accepts_an_explicit_matching_synthetic_policy(self):
        with tempfile.TemporaryDirectory() as folder:
            market = Path(folder) / "market.toml"
            identity = Path(folder) / "identity.toml"
            policy = Path(folder) / "policy.json"
            market.write_text('[vars]\nMARKETPLACE_ORIGIN="https://store.test"\n'
                              '[[services]]\nbinding="CUSTOMER_IDENTITY"\nservice="test-identity"\n')
            identity.write_text('name="test-identity"\n[vars]\nMARKETPLACE_ORIGIN="https://store.test"\n'
                                'OIDC_ISSUER="https://issuer.test"\nOIDC_CLIENT_ID="test-client"\n')
            policy.write_text(json.dumps(self.policy))
            result = subprocess.run([sys.executable, str(SCRIPT), "--market-config", str(market),
                                     "--identity-config", str(identity), "--callback-allowlist", str(policy)],
                                    text=True, capture_output=True)
            self.assertEqual(result.returncode, 0)
            self.assertIn("provider callback registration remain unverified", result.stdout)


if __name__ == "__main__":
    unittest.main()
