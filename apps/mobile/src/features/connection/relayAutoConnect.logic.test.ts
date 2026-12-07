import { describe, expect, it } from "vite-plus/test";

import { relayEnvironmentsToAdd } from "./relayAutoConnect.logic";

describe("relayEnvironmentsToAdd", () => {
  it("adds nothing on an account's first listing, and records it", () => {
    const first = relayEnvironmentsToAdd(null, ["mac", "old-sandbox"]);
    expect(first.add).toEqual([]);
    expect([...first.seen]).toEqual(["mac", "old-sandbox"]);
  });

  it("adds what appears later, once", () => {
    const later = relayEnvironmentsToAdd(new Set(["mac"]), ["mac", "sandbox"]);
    expect(later.add).toEqual(["sandbox"]);
    expect(relayEnvironmentsToAdd(later.seen, ["mac", "sandbox"]).add).toEqual([]);
  });

  it("does not bring back one that went away and was seen before", () => {
    const seen = new Set(["mac", "removed"]);
    expect(relayEnvironmentsToAdd(seen, ["mac", "removed"]).add).toEqual([]);
  });
});
