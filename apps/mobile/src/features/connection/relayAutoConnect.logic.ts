/**
 * Which newly listed environments to add, and what is seen afterwards. The first listing for an
 * account only records what is there: what was already on it stays the person's to add.
 */
export function relayEnvironmentsToAdd(
  seen: ReadonlySet<string> | null,
  listed: ReadonlyArray<string>,
): { readonly add: ReadonlyArray<string>; readonly seen: ReadonlySet<string> } {
  const next = new Set([...(seen ?? []), ...listed]);
  return { add: seen === null ? [] : listed.filter((id) => !seen.has(id)), seen: next };
}
