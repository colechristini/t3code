import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentConnectionPhase } from "@t3tools/client-runtime/connection";
import type { EnvironmentId } from "@t3tools/contracts";
import { useState } from "react";

import { sandboxOperationAtom } from "../../state/sandbox";
import {
  connectionMayBeAsleepSandbox,
  resolveEnvironmentSandbox,
  type EnvironmentSandbox,
} from "./sandbox-presentation";
import { useSandboxHost, useSandboxPreferences } from "./useSandboxHost";
import { useSandboxStatus } from "./useSandboxStatus";

/**
 * The sandbox behind a thread's environment while it is unreachable, and whether it is asleep.
 * Its host is asked once the connection has failed, which is all a sleeping sandbox shows of
 * itself, and until it connects: a retry in between must not make the answer come and go.
 */
export function useEnvironmentSandbox(
  environmentId: EnvironmentId | null,
  connectionPhase: EnvironmentConnectionPhase,
): EnvironmentSandbox | null {
  const { sandboxEnvironments } = useSandboxPreferences();
  const { host } = useSandboxHost();
  const [failedEnvironmentId, setFailedEnvironmentId] = useState<EnvironmentId | null>(null);
  const nextFailedEnvironmentId =
    environmentId === null || connectionPhase === "connected"
      ? null
      : connectionMayBeAsleepSandbox(connectionPhase)
        ? environmentId
        : failedEnvironmentId === environmentId
          ? environmentId
          : null;
  if (nextFailedEnvironmentId !== failedEnvironmentId) {
    setFailedEnvironmentId(nextFailedEnvironmentId);
  }
  const status = useSandboxStatus(
    nextFailedEnvironmentId !== null && host !== null ? host.environmentId : null,
  );
  const operation = useAtomValue(sandboxOperationAtom);
  if (environmentId === null || connectionPhase === "connected") return null;
  return resolveEnvironmentSandbox({
    environmentId,
    rememberedName: sandboxEnvironments[environmentId],
    sandboxes: status.data?.sandboxes ?? null,
    wakingName:
      operation?.kind === "open" && operation.phase === "running" ? operation.sandboxName : null,
  });
}
