import { describe, expect, it } from "@effect/vitest";

import { projectThreadContentPresentation } from "./threadContentPresentation";

describe("thread content presentation", () => {
  it("renders cached detail while its environment reconnects", () => {
    expect(
      projectThreadContentPresentation({
        hasDetail: true,
        detailError: null,
        detailDeleted: false,
        connectionState: "reconnecting",
      }),
    ).toEqual({ kind: "ready" });
  });

  it("explains uncached detail while disconnected instead of loading forever", () => {
    expect(
      projectThreadContentPresentation({
        hasDetail: false,
        detailError: null,
        detailDeleted: false,
        connectionState: "error",
      }),
    ).toEqual({
      kind: "unavailable",
      title: "Messages not cached",
      detail: "Reconnect this environment to load the conversation.",
    });
  });

  it("says a sandbox is asleep instead of loading while its connection retries", () => {
    const retrying = {
      hasDetail: false,
      detailError: null,
      detailDeleted: false,
      connectionState: "reconnecting",
    } as const;
    expect(
      projectThreadContentPresentation({
        ...retrying,
        sandbox: { name: "api-fix", state: "asleep" },
      }),
    ).toEqual({
      kind: "unavailable",
      title: "api-fix is asleep",
      detail: "Wake it to open this thread.",
    });
    // Once it is waking, the messages are on their way.
    expect(
      projectThreadContentPresentation({
        ...retrying,
        sandbox: { name: "api-fix", state: "waking" },
      }),
    ).toEqual({ kind: "loading" });
  });
});
