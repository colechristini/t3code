import {
  RelayConnectionRegistration,
  RelayConnectionTarget,
} from "@t3tools/client-runtime/connection";
import { managedRelaySessionAtom } from "@t3tools/client-runtime/relay";
import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import * as Option from "effect/Option";
import * as SecureStore from "expo-secure-store";

import { environmentCatalog } from "../../connection/catalog";
import { whenProtectedDataAvailable } from "../../lib/protectedData";
import { appAtomRegistry } from "../../state/atom-registry";
import { relayEnvironmentDiscovery } from "../../state/relay";
import { relayEnvironmentsToAdd } from "./relayAutoConnect.logic";

const storageKey = (accountId: string) => `s3.connect-auto-add.v1.${accountId}`;

async function loadSeen(accountId: string): Promise<Set<string> | null> {
  try {
    await whenProtectedDataAvailable();
    const raw = await SecureStore.getItemAsync(storageKey(accountId));
    if (raw === null) return null;
    const value: unknown = JSON.parse(raw);
    return new Set(
      Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [],
    );
  } catch {
    return null;
  }
}

/**
 * Switches on, once, each environment that newly appears on the signed-in S3 Connect account
 * (a sandbox linked from elsewhere), so it shows up without being added by hand. One the person
 * removes stays removed. App-lifetime.
 */
export function installRelayAutoConnect(): () => void {
  let disposed = false;
  let accountId: string | null = null;
  let seen: Set<string> | null | undefined;
  let working = false;

  const reconcile = async () => {
    const account = accountId;
    if (disposed || working || account === null || seen === undefined) return;
    const discovery = appAtomRegistry.get(relayEnvironmentDiscovery.stateValueAtom);
    if (!discovery.listed || discovery.refreshing || Option.isSome(discovery.error)) return;
    const environments = [...discovery.environments.values()].map((entry) => entry.environment);
    const { add, seen: next } = relayEnvironmentsToAdd(
      seen,
      environments.map((environment) => environment.environmentId),
    );
    if (next.size === (seen?.size ?? -1) && add.length === 0) return;
    working = true;
    try {
      for (const environment of environments.filter((candidate) =>
        add.includes(candidate.environmentId),
      )) {
        await runAtomCommand(
          appAtomRegistry,
          environmentCatalog.register,
          new RelayConnectionRegistration({
            target: new RelayConnectionTarget({
              environmentId: environment.environmentId,
              label: environment.label,
            }),
          }),
          { label: "S3 Connect auto-add", reportFailure: false },
        );
      }
      if (accountId !== account) return;
      seen = new Set(next);
      await SecureStore.setItemAsync(storageKey(account), JSON.stringify([...seen])).catch(
        () => {},
      );
    } finally {
      working = false;
    }
  };

  const onSession = () => {
    const session = appAtomRegistry.get(managedRelaySessionAtom);
    const next = session?.accountId ?? null;
    if (next === accountId) return;
    accountId = next;
    seen = undefined;
    if (next === null) return;
    void loadSeen(next).then((loaded) => {
      if (disposed || accountId !== next) return;
      seen = loaded;
      // Connect environments are listed only once something asks: ask at sign-in and launch.
      void runAtomCommand(appAtomRegistry, relayEnvironmentDiscovery.refresh, undefined, {
        label: "S3 Connect auto-add",
        reportFailure: false,
      });
      void reconcile();
    });
  };

  const unsubscribeSession = appAtomRegistry.subscribe(managedRelaySessionAtom, onSession, {
    immediate: true,
  });
  const unsubscribeDiscovery = appAtomRegistry.subscribe(
    relayEnvironmentDiscovery.stateValueAtom,
    () => void reconcile(),
  );
  return () => {
    disposed = true;
    unsubscribeSession();
    unsubscribeDiscovery();
  };
}
