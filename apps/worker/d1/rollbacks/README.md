<!-- coderabbit-ai-generated:v1 -->

# Guarded rollback scripts

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a5b930feb0aab628ca424af93ed0e7cc95b2185f1c295382f96a9920495d6487 -->

Guarded scripts are outside the forward migrations directory and never run automatically. Coverage is per migration; a missing down script does not imply that a migration can be reversed. For Marketplace, run the empty-only 0059 publications rollback before 0051 owner submissions or 0036 seller submissions. It aborts if any listing, listing event, enquiry or activity exists. The older submission scripts abort while the listing view remains. If any guard rejects the rollback, preserve records and recover forward or use the approved backup procedure.

<!-- /coderabbit-ai-generated:v1 -->

Stop all writers and retain a verified backup before using these scripts. Apply them in descending order, after rolling back the application to code compatible with the target schema. Each script aborts if its relevant tables contain data, including evidence that would otherwise be lost. They remove the matching `d1_migrations` entry only after the schema changes; a later Wrangler migration can reapply it.

These scripts are administrative recovery tools, not a substitute for backup and restore. An interrupted multi-statement rollback can leave a partial schema and requires inspection and recovery. A failed guard can leave the empty `_rollback_guard` helper table; retrying a script reuses it. Never remove operational history to satisfy a guard.
