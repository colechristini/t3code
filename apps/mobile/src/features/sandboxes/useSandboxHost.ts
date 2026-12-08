import { useAtomValue } from "@effect/atom-react";
import { normalizeSandboxControlPlaneUrl } from "@t3tools/client-runtime/state/sandbox";
import { AsyncResult } from "effect/reactivity";

import { useEnvironments } from "../../state/environments";
import { mobilePreferencesAtom } from "../../state/preferences";
import { failedSandboxHostsAtom } from "../../state/sandbox";
import { resolveSandboxHost } from "./sandbox-presentation";

/** The sandbox preferences this device has saved, empty until they load. */
export function useSandboxPreferences() {
  const preferences = useAtomValue(mobilePreferencesAtom);
  const saved = AsyncResult.isSuccess(preferences) ? preferences.value : {};
  return {
    controlPlaneUrl: saved.sandboxControlPlaneUrl ?? "",
    hostEnvironmentId: saved.sandboxHostEnvironmentId,
    sandboxEnvironments: saved.sandboxEnvironments ?? {},
  };
}

/**
 * Where sandbox requests go: the control plane itself, asked from this device, when one is set
 * (`CONTROL_PLANE_SANDBOX_HOST`); otherwise the connected environment whose server runs them,
 * passing over one that cannot answer. Finding that out asks an environment for its sandboxes,
 * so a screen that seldom needs a host passes `idle` until it does, and gets none.
 */
export function useSandboxHost(options?: { readonly idle?: boolean }) {
  const { environments } = useEnvironments();
  const { controlPlaneUrl, hostEnvironmentId, sandboxEnvironments } = useSandboxPreferences();
  const controlPlane = normalizeSandboxControlPlaneUrl(controlPlaneUrl);
  const idle = options?.idle === true;
  const selection = {
    environments: idle ? [] : environments,
    preferredEnvironmentId: hostEnvironmentId,
    sandboxEnvironments,
    controlPlaneUrl: idle ? null : controlPlane,
  };
  // In direct mode no environment is asked, so none needs to be tried.
  const order =
    controlPlane === null
      ? resolveSandboxHost(selection).candidates.map((candidate) => candidate.environmentId)
      : [];
  const failed = useAtomValue(failedSandboxHostsAtom(order.join("\n")));
  return resolveSandboxHost({ ...selection, failed });
}
