/** Support the pre-0053 schema without suppressing errors in an installed projection. */
export async function accuracySource(db: { prepare(sql: string): { all<T>(): Promise<{ results: T[] }> } }) {
  const views = await db
    .prepare("SELECT name FROM sqlite_master WHERE type='view' AND name='sports_accuracy_current'")
    .all<{ name: string }>();
  return views.results.length ? "sports_accuracy_current" : "sports_accuracy";
}
