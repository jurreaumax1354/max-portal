"""Compare a local SQLite snapshot with an independently approved reference.

No migrations are loaded. Supply offline, stable exports (including any required
SQLite sidecars) and the expected last d1_migrations name for this database.
Run separately for the Marketplace pilot and private payment adapter.
"""
import argparse
from contextlib import closing
import json
from pathlib import Path
import sqlite3

REQUIRED = {
    "marketplace": set("customer_accounts customer_library marketplace_orders marketplace_offers marketplace_offer_reviews marketplace_attempts marketplace_attempt_events marketplace_manifests marketplace_revocations marketplace_retrievals marketplace_retrieval_events".split()),
    "adapter": {"checkout_sessions"},
}
MARKETPLACE_OBJECTS = set("""marketplace_current_offers marketplace_order_review_ref
marketplace_order_free_entitlement marketplace_order_acceptance_immutable marketplace_single_pilot_offer
marketplace_review_customer_time marketplace_review_issued_at marketplace_offer_revision
marketplace_offer_release_revision marketplace_offer_creator_revision
pilot_legacy_hold pilot_retry pilot_attempt pilot_event pilot_link pilot_linked pilot_payment_guard
pilot_publish pilot_manifest_update pilot_manifest_delete pilot_revocation_delete
pilot_revocation_update pilot_pin pilot_response""".split())


def open_readonly(path):
    return sqlite3.connect(path.resolve(strict=True).as_uri() + "?mode=ro", uri=True)


def snapshot(conn):
    catalog = {(kind, name): (table, sql) for kind, name, table, sql in conn.execute(
        "SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*'"
    )}
    tables = sorted(name for kind, name in catalog if kind == "table")
    columns, foreign, indexes = {}, {}, {}
    for table in tables:
        columns[table] = conn.execute("SELECT * FROM pragma_table_xinfo(?)", (table,)).fetchall()
        foreign[table] = conn.execute("SELECT * FROM pragma_foreign_key_list(?)", (table,)).fetchall()
        entries = conn.execute('SELECT name,"unique",origin,partial FROM pragma_index_list(?) ORDER BY name', (table,)).fetchall()
        indexes[table] = [(entry, conn.execute("SELECT * FROM pragma_index_xinfo(?)", (entry[0],)).fetchall()) for entry in entries]
    history = None
    if "d1_migrations" in tables:
        history = [row[0] for row in conn.execute("SELECT name FROM d1_migrations ORDER BY id")]
    return catalog, columns, foreign, indexes, history


def verify(target, reference, profile, expected_last):
    checks = {key: {"status": "NOT_CHECKED"} for key in (
        "objects_and_constraints", "columns_and_primary_keys", "foreign_keys", "indexes", "migration_history"
    )}
    try:
        if target.resolve(strict=True).samefile(reference.resolve(strict=True)):
            return {"status": "UNAVAILABLE", "reason": "Reference must be a separate approved snapshot", "checks": checks}
        with closing(open_readonly(target)) as tc, closing(open_readonly(reference)) as rc:
            tc.execute("BEGIN")
            rc.execute("BEGIN")
            actual, expected = snapshot(tc), snapshot(rc)
    except (OSError, sqlite3.Error) as error:
        return {"status": "UNAVAILABLE", "reason": str(error), "checks": checks}

    required = REQUIRED[profile]
    def missing(catalog, columns):
        absent = required - columns.keys()
        if profile == "marketplace":
            absent |= MARKETPLACE_OBJECTS - {name for _, name in catalog}
        return sorted(absent)

    missing_ref = missing(*expected[:2])
    if missing_ref:
        return {"status": "UNAVAILABLE", "incomplete_reference": missing_ref, "checks": checks}

    for key, left, right in zip(list(checks)[:-1], actual[:4], expected[:4]):
        changed = sorted(str(name) for name in left.keys() | right.keys() if left.get(name) != right.get(name))
        checks[key] = {"status": "FAIL" if changed else "PASS", "differences": changed}
    current, baseline = actual[4], expected[4]
    if baseline and baseline[-1] != expected_last:
        checks["migration_history"] = {"status": "UNAVAILABLE", "reason": "Reference history does not match expected version"}
    elif current is None or baseline is None:
        checks["migration_history"] = {"status": "NOT_CHECKED", "reason": "Migration ledger unavailable in one or both snapshots"}
    else:
        matched = bool(current and current[-1] == expected_last and current == baseline and len(set(current)) == len(current))
        checks["migration_history"] = {"status": "PASS" if matched else "FAIL",
            "expected_last": expected_last, "actual_last": current[-1] if current else None}
    statuses = {c["status"] for c in checks.values()}
    return {"status": "FAIL" if "FAIL" in statuses else "PASS" if statuses == {"PASS"} else "PARTIAL",
            "checks": checks}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("--reference", type=Path, required=True)
    parser.add_argument("--profile", choices=REQUIRED, required=True)
    parser.add_argument("--expected-last-migration", required=True)
    args = parser.parse_args()
    result = verify(args.snapshot, args.reference, args.profile, args.expected_last_migration)
    print(json.dumps(result, indent=2))
    raise SystemExit({"PASS": 0, "FAIL": 1, "PARTIAL": 2, "UNAVAILABLE": 3}[result["status"]])
