"""Offline staging isolation checks. Does not contact Cloudflare or read secrets."""
from pathlib import Path
import tomllib
from uuid import UUID


def database(config):
    matches = [item for item in config.get("d1_databases", []) if item.get("binding") == "DB"]
    return matches[0] if len(matches) == 1 else {}


def d1_id(value):
    try:
        return UUID(value) if isinstance(value, str) else None
    except ValueError:
        return None


def declared_ids(databases):
    return {d1_id(item.get(key)) for item in databases for key in ("database_id", "preview_database_id")} - {None}


def blockers(portal, market, executor):
    stage = portal.get("env", {}).get("staging", {})
    store = market.get("env", {}).get("staging", {})
    target = stage.get("name")
    if not target or target in {item.get("name") for item in (portal, market, store, executor)}:
        yield "Portal needs a distinct named staging Worker."
    if stage.get("main", portal.get("main")) != "apps/worker/src/index.ts":
        yield "Portal staging must use the private Portal entry point."
    if (stage.get("workers_dev") is not False or stage.get("preview_urls") is not False
            or stage.get("routes") != [] or stage.get("route")):
        yield "Keep Portal staging ingress disabled before approval."
    settings = stage.get("vars", {})
    if settings.get("ENVIRONMENT") != "staging" or settings.get("ENV") != "production":
        yield "Declare ENVIRONMENT=staging and enforce production safeguards with ENV=production."
    if any(settings.get(key, "false") != "false" for key in (
            "PROJECT_ORCHESTRATION_ENABLED", "RESEARCH_RUNTIME_ENABLED",
            "PROJECT_ICV_EMBEDDED_ENABLED", "PROJECT_ICV_EXECUTOR_ENABLED", "RESEARCH_SOURCE_EMBEDDED_ENABLED",
            "PROJECT_ICV_ALLOW_BILLABLE_PROVIDER", "EXA_SEARCH_ENABLED")):
        yield "Disable automatic execution and billable routes before initial inspection."
    db = database(stage)
    defaults = [item for config in (portal, market, executor) for item in config.get("d1_databases", [])]
    store_db = database(store)
    store_id = d1_id(store_db.get("database_id"))
    default_ids = declared_ids(defaults)
    if not store_id or not store_db.get("database_name"):
        yield "Marketplace staging needs its own complete DB binding."
    for key in ("database_id", "preview_database_id"):
        if key in store_db and (not d1_id(store_db[key]) or d1_id(store_db[key]) in default_ids):
            yield f"Marketplace staging {key} must identify a distinct non-production database."
    if store_db.get("database_name") and store_db["database_name"] in {item.get("database_name") for item in defaults}:
        yield "Marketplace staging DB database_name must not reuse a production name."
    others = defaults + store.get("d1_databases", [])
    reserved_ids = declared_ids(others)
    identifier = d1_id(db.get("database_id"))
    if not identifier:
        yield "Portal staging DB needs a provisioned database_id; placeholders cannot pass."
    elif identifier in reserved_ids:
        yield "Portal staging DB database_id must not reuse a production or Marketplace database."
    if "preview_database_id" in db and (not d1_id(db["preview_database_id"])
                                      or d1_id(db["preview_database_id"]) in reserved_ids):
        yield "Portal staging preview_database_id must not reuse a production or Marketplace database."
    name = db.get("database_name")
    if not name or name in {item.get("database_name") for item in others}:
        yield "Portal staging DB needs a distinct database_name."
    sports = [service for service in store.get("services", []) if service.get("binding") == "SPORTS_API"]
    if (not target or target == portal.get("name") or len(sports) != 1
            or sports[0].get("service") != target or "environment" in sports[0]):
        yield "Marketplace staging SPORTS_API must target only the named isolated Portal staging Worker."
    if stage.get("triggers", portal.get("triggers", {})).get("crons"):
        yield "Review active schedules before the isolated rehearsal."
    for service in stage.get("services", []):
        if service.get("binding") == "PROJECT_ICV_EXECUTOR":
            peer = executor.get("env", {}).get("staging", {})
            if (not peer.get("name") or service.get("service") != peer["name"]
                    or peer["name"] == executor.get("name")
                    or not db.get("database_id") or database(peer).get("database_id") != db["database_id"]):
                yield "Private project executor must use its staging Worker and the same isolated Portal D1."


def main():
    root = Path(__file__).resolve().parents[1]
    manifests = [tomllib.loads((root / name).read_text(encoding="utf-8")) for name in
                 ("wrangler.toml", "wrangler.marketplace.toml", "wrangler.project-icv.toml")]
    findings = list(blockers(*manifests))
    for finding in findings:
        print("BLOCKED:", finding)
    print("Source checks only. Hosted rehearsal remains NO-GO without independent evidence and release approval.")
    return int(bool(findings))


if __name__ == "__main__":
    raise SystemExit(main())
