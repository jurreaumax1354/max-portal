#!/usr/bin/env python3
"""Check supplied Wrangler templates for the documented customer sign-in contract.

This opt-in check reads local files only; it cannot attest deployed bindings,
provider registration or secrets. Requires Python 3.11+ and Node 22.12+.
"""

import argparse
import json
from pathlib import Path
import subprocess
import sys
import tomllib
from urllib.parse import urlsplit


def scope(config, environment, label):
    if not environment:
        return config
    environments = config.get("env", {})
    if not isinstance(environments, dict) or not isinstance(environments.get(environment), dict):
        raise ValueError(f"{label}: named environment is missing")
    # Wrangler vars and service bindings are not inherited by named environments.
    return environments[environment]


def callback_origin(value):
    if not isinstance(value, str) or any(char.isspace() or char == "\\" for char in value):
        return None
    try:
        parsed = urlsplit(value)
        parsed.port  # Reject malformed or out-of-range ports.
    except ValueError:
        return None
    if (parsed.scheme != "https" or not parsed.hostname or parsed.username is not None
            or parsed.password is not None or parsed.path not in ("", "/")
            or parsed.query or parsed.fragment):
        return None
    return value.removesuffix("/")


def browser_origin(value):
    """Use the Worker's WHATWG URL semantics without making a network request."""
    program = ('const fs=require("node:fs");'
               'try { process.stdout.write(new URL(fs.readFileSync(0,"utf8")).origin); }'
               'catch { process.exitCode=1; }')
    try:
        result = subprocess.run(["node", "-e", program], input=value, text=True,
                                capture_output=True, timeout=5, check=False)
    except (OSError, subprocess.TimeoutExpired):
        return None
    return result.stdout if result.returncode == 0 else None


def check(market, identity, market_env=None, identity_env=None, callback_policy=None):
    errors = []
    declared_envs = market.get("env", {})
    declared_envs = declared_envs if isinstance(declared_envs, dict) else {}
    policy_envs = {}
    if callback_policy is not None:
        if not isinstance(callback_policy, dict) or any(key not in ("base", "environments") for key in callback_policy):
            errors.append("Callback allowlist must contain only base and environments keys.")
        else:
            policy_envs = callback_policy.get("environments", {})
            if not isinstance(policy_envs, dict):
                errors.append("Callback allowlist environments must be an object.")
                policy_envs = {}
            elif any(key not in declared_envs for key in policy_envs):
                errors.append("Callback allowlist contains an environment absent from the supplied Marketplace config.")
    try:
        market = scope(market, market_env, "Marketplace")
        identity = scope(identity, identity_env, "Identity")
    except ValueError as error:
        return [str(error)]

    bindings = market.get("services", [])
    if not isinstance(bindings, list):
        bindings = []
    matches = [item for item in bindings if isinstance(item, dict)
               and item.get("binding") == "CUSTOMER_IDENTITY"]
    if len(matches) != 1:
        errors.append("Marketplace must declare exactly one CUSTOMER_IDENTITY service binding.")
    else:
        target = identity.get("name")
        if not isinstance(target, str) or not target.strip():
            errors.append("Identity Worker name is missing; its target cannot be verified.")
        elif matches[0].get("service") != target:
            errors.append("CUSTOMER_IDENTITY does not target the supplied identity Worker name.")
        if "environment" in matches[0]:
            errors.append("Service binding specifies an environment; verify that target manually.")

    market_vars = market.get("vars", {})
    identity_vars = identity.get("vars", {})
    market_vars = market_vars if isinstance(market_vars, dict) else {}
    identity_vars = identity_vars if isinstance(identity_vars, dict) else {}
    market_origin = callback_origin(market_vars.get("MARKETPLACE_ORIGIN"))
    identity_origin = callback_origin(identity_vars.get("MARKETPLACE_ORIGIN"))
    if not market_origin:
        errors.append("Marketplace MARKETPLACE_ORIGIN must be an HTTPS origin.")
    if not identity_origin:
        errors.append("Identity MARKETPLACE_ORIGIN must be an HTTPS origin.")
    if market_origin and identity_origin and market_origin != identity_origin:
        errors.append("Marketplace and identity callback origins do not match.")

    # The Marketplace Worker falls back only when ALLOWED_ORIGINS is absent;
    # an explicit empty string is an empty allowlist, not a request to fall back.
    cors_value = market_vars.get("ALLOWED_ORIGINS", market_vars.get("MARKETPLACE_ORIGIN", ""))
    cors_origins = ([item.strip() for item in cors_value.split(",") if item.strip()]
                    if isinstance(cors_value, str) else [])
    if market_origin:
        actual_origin = browser_origin(market_origin)
        if actual_origin is None:
            errors.append("Could not determine the browser Origin; check Node and the configured origin.")
        elif actual_origin not in cors_origins:
            errors.append("Marketplace callback origin is not permitted by its effective CORS allowlist.")

    # This file is a supplied policy, not a read of provider registration.
    if market_env:
        callbacks = policy_envs.get(market_env)
    else:
        callbacks = callback_policy.get("base") if isinstance(callback_policy, dict) else None
    if not isinstance(callbacks, list) or not callbacks:
        errors.append("An explicit callback allowlist is required for the selected Marketplace environment.")
    elif (not all(isinstance(item, str) and item.endswith("/account")
                  and callback_origin(item[:-len("/account")]) == item[:-len("/account")]
                  for item in callbacks) or len(set(callbacks)) != len(callbacks)):
        errors.append("The selected callback allowlist must contain unique exact HTTPS /account URLs.")
    elif market_origin and market_origin + "/account" not in callbacks:
        errors.append("The Marketplace callback is not in the selected environment's explicit allowlist.")
    for key in ("OIDC_ISSUER", "OIDC_CLIENT_ID"):
        value = identity_vars.get(key)
        if not isinstance(value, str) or not value.strip() or "REPLACE-WITH" in value.upper():
            errors.append(f"Identity {key} is missing or a placeholder.")
    return errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--market-config", type=Path, default=Path("wrangler.marketplace.toml"))
    parser.add_argument("--identity-config", type=Path, default=Path("wrangler.customer-identity.toml"))
    parser.add_argument("--market-env", help="Named Marketplace environment; default is the base config")
    parser.add_argument("--identity-env", help="Named identity environment; default is the base config")
    parser.add_argument("--callback-allowlist", type=Path,
                        help="JSON file with base and environments entries for approved exact callback URLs")
    args = parser.parse_args()
    try:
        with args.market_config.open("rb") as file:
            market = tomllib.load(file)
        with args.identity_config.open("rb") as file:
            identity = tomllib.load(file)
        policy = None
        if args.callback_allowlist:
            with args.callback_allowlist.open(encoding="utf-8") as file:
                policy = json.load(file)
        errors = check(market, identity, args.market_env, args.identity_env, policy)
    except (OSError, tomllib.TOMLDecodeError, ValueError):
        print("Could not read the supplied configuration or callback policy files.", file=sys.stderr)
        return 2
    for error in errors:
        print(f"BLOCKED: {error}")
    if errors:
        return 1
    print("Static template checks passed. Deployed bindings, secrets and provider callback registration remain unverified.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
