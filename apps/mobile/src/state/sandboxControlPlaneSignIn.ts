/**
 * This device's own sign-ins to sbxctl control planes, at the issuer each names, kept in the
 * secure store by address. The flow is `@t3tools/shared/sandbox/controlPlaneSignIn`, the same one
 * an S3 server runs for its web and desktop clients.
 */
import {
  type ControlPlaneSession,
  createControlPlaneSignIns,
} from "@t3tools/shared/sandbox/controlPlaneSignIn";
import * as SecureStore from "expo-secure-store";

const keyFor = (url: string) =>
  `t3code.sandbox-control-plane.${url.replace(/[^A-Za-z0-9._-]/g, "_")}`;

export const controlPlaneSignIns = createControlPlaneSignIns({
  store: {
    read: async (url) => {
      const raw = await SecureStore.getItemAsync(keyFor(url)).catch(() => null);
      if (!raw) return null;
      try {
        const session = JSON.parse(raw) as ControlPlaneSession;
        return typeof session.token === "string" ? session : null;
      } catch {
        return null;
      }
    },
    write: async (url, session) => {
      if (session) await SecureStore.setItemAsync(keyFor(url), JSON.stringify(session));
      else await SecureStore.deleteItemAsync(keyFor(url));
    },
  },
});
