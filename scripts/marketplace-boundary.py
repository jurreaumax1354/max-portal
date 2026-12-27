"""Local manifest inspection only. Emit classifications, never environment values."""
import json
import sys
import tomllib
from uuid import UUID
from pathlib import Path


def config(suffix):
    with Path(f"wrangler{suffix}.toml").open("rb") as stream:
        return tomllib.load(stream)


def storage_state(app, peers):
    """Check isolation in both directions, including non-default Worker environments."""
    databases = app.get("d1_databases", [])
    if len(databases) != 1:
        return "missing or mixed"
    db = databases[0]
    try:
        identifier = UUID(str(db.get("database_id")))
    except ValueError:
        return "missing or mixed"
    if not identifier.int:
        return "missing or mixed"
    unresolved = False
    for peer in peers:
        for other in peer.get("d1_databases", []):
            try:
                peer_id = UUID(str(other.get("database_id")))
                if peer_id == identifier:
                    return "shared"
                if not peer_id.int:
                    unresolved = True
            except ValueError:
                unresolved = True
    if unresolved:
        return "missing or mixed"
    if db.get("binding") != "MARKETPLACE_DB" or db.get("migrations_dir") != "apps/worker/d1/marketplace":
        return "missing or mixed"
    return "declared"


def inspect():
    portal, market, identity, payments = map(config, ("", ".marketplace", ".customer-identity", ".customer-payments"))
    peers = [entry for worker in (portal, identity, payments, market)
             for entry in (worker, *worker.get("env", {}).values())]
    workers = {w["name"]: w for w in (portal, market, identity, payments)}
    domains = {}
    for name, app in (("production", market), ("staging", market["env"]["staging"])):
        edges = []

        def edge(target, kind, state, impact, action, source="MAX-MARKETPLACE"):
            edges.append(dict(environment=name, source=source, target=target, kind=kind, state=state,
                              impact=impact, next=action, evidence="Wrangler declarations only"))

        bindings = {s["binding"]: s["service"] for s in app.get("services", [])}
        settings = app.get("vars", {})
        edge("D1", "storage", storage_state(app, (peer for peer in peers if peer is not app)),
             "Customer and staff data must not share storage or schema.",
             "Require dedicated MARKETPLACE_DB, approved customer-only migration, hold transfer and restore proof.")
        seen = set()

        def visit(worker):
            for binding in worker.get("services", []):
                dest = binding["service"]
                if dest in seen:
                    continue
                seen.add(dest)
                if dest in workers and dest != portal["name"]:
                    visit(workers[dest])

        visit(app)
        edge("Portal-OS1", "service", "coupled" if portal["name"] in seen else "no declared path",
             "Sports telemetry may cross environments.", "Use an approved environment-specific projection or leave disabled.")
        edge("external services", "transitive", "unresolved" if seen - workers.keys() else "local inventory only",
             "Unknown downstream routes cannot establish independence.", "Verify deployed routing and downstream grants.")
        edge("customer sessions", "identity", "declared" if settings.get("MARKETPLACE_DOMAIN") == name and
             settings.get("ENVIRONMENT") == name and app["name"] != portal["name"] else "mismatch",
             "Mismatched runtime or session audience.", "Verify isolated authority, callback, origin and revocation.")
        for key in ("CUSTOMER_IDENTITY", "PAYMENTS", "DOWNLOADS"):
            target = bindings.get(key)
            edge(key, "private binding", "missing" if not target else "coupled" if target == portal["name"] else "unverified",
                 "Sign-in, checkout or delivery unavailable.", "Approve scoped provider, isolated storage, service identity and limits.")
        iv = identity["vars"]
        edge("OIDC", "callback", "unverified" if iv.get("MARKETPLACE_ORIGIN") == settings.get("MARKETPLACE_ORIGIN")
             and not any("REPLACE" in iv.get(k, "REPLACE") for k in ("OIDC_ISSUER", "OIDC_CLIENT_ID")) else "mismatch or placeholder",
             "Identity configuration cannot establish customer access.", "Validate issuer, client audience and callback.", "CUSTOMER_IDENTITY")
        edge("settlement", "webhook", "test only", "Payment Worker supports test keys and separate checkout storage.",
             "Approve beneficiary, webhook reconciliation interface and dedicated provider ledger.", "PAYMENTS")
        edge("secret store", "credentials", "coupled" if any(k.startswith(("STAFF_", "GOVERNOR_")) or
             k.endswith(("_TOKEN", "_SECRET", "_KEY")) for k in settings) else "unverified",
             "Plaintext or reused grants break isolation.", "Independently verify scoped references, rotation and revocation.")
        edge("Marketplace control", "reporting", "not authorised", "Legacy staff routes require direct table access.",
             "Approve private reporting credentials and operational mandates.", "Portal-OS1")
        edge("Marketplace catalogue", "release", "blocked", "Local references cannot authorise distribution.",
             "Verify origin, version, digest, rights and Founder release via MII_FACTORY_RECORDS.", "MAX Factory")
        edge("Commerce holds", "governance", "blocked", "A new empty audit store must not clear existing holds.",
             "Reconcile all holds and establish authenticated revocation propagation before cutover.", "Portal-OS1")
        edge("staging namespaces", "legacy exports", "review" if app.get("exports") else "not declared",
             "Class exports preserve old namespaces; not proof of active access.", "Inventory namespace ownership without deleting state.")
        domains[name] = edges
    return domains


if __name__ == "__main__":
    inventory = inspect()
    if len(sys.argv) == 1:
        print(json.dumps(inventory))
    else:
        # No hosted migration or release adapter is approved for this profile.
        for item in inventory[sys.argv[1]]:
            print(item["target"], item["state"])
        if any(item["state"] not in {"declared", "no declared path", "local inventory only", "not declared", "verified"}
               for item in inventory[sys.argv[1]]):
            raise SystemExit("Blocked: independent hosted schema, controls and approval not established")
