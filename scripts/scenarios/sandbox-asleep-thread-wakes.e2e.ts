// @effect-diagnostics nodeBuiltinImport:off -- The scenario is its own control plane, and writes a fake `sbx`.
import * as NodeHttp from "node:http";
import * as NodePath from "node:path";

import { writeFakeCli } from "@t3tools/provider-testing/fakeCli";
import { expect } from "e2e";

import { T3_HOME } from "../e2e.config.ts";
import { SECOND_HOME, startSecondServer } from "./second-server.ts";
import { environmentId, makeState, runPromise, test, WEB } from "./t3.ts";

const SANDBOX = "api-fix";

test(
  "A thread on a sandbox that went to sleep offers to wake it, and opens once it is awake",
  WEB,
  async ({ t3, app, screen }) => {
    const devUrl = app.baseUrl ?? "";
    // The sandbox: a second server, off while asleep. The control plane lists it as the saved
    // connection it is, and starts it again when asked to wake it.
    let sandbox = startSecondServer(devUrl);
    let listed: { readonly host: string; readonly environmentId: string } | null = null;
    let workdir = "/work";
    let awake = true;
    const controlPlane = NodeHttp.createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on("data", (chunk: Buffer) => chunks.push(chunk));
      request.on("end", () => {
        const { argv = [] } = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
          readonly argv?: ReadonlyArray<string>;
        };
        const called = (document: unknown) =>
          response
            .writeHead(200, { "Content-Type": "application/json" })
            .end(JSON.stringify({ exit: 0, stdout: JSON.stringify(document), stderr: "" }));
        if (request.url === "/v1/call" && argv[0] === "profile") {
          called({
            defaultProfile: "team",
            profiles: [{ name: "team", provider: "modal", plugins: ["s3"], isDefault: true }],
          });
        } else if (request.url === "/v1/call" && argv[0] === "ls") {
          called(
            listed === null
              ? []
              : [
                  {
                    name: SANDBOX,
                    profile: "team",
                    status: awake ? "awake" : "asleep",
                    s3EnvironmentId: listed.environmentId,
                  },
                ],
          );
        } else if (request.url === "/v1/run" && argv[0] === "up" && listed !== null) {
          const woken = { workdir, s3EnvironmentId: listed.environmentId };
          sandbox = startSecondServer(devUrl, { host: listed.host });
          void sandbox.ready.then(() => {
            awake = true;
            response
              .writeHead(200, { "Content-Type": "application/x-ndjson" })
              .end(
                [{ out: JSON.stringify({ sandbox: woken }) }, { exit: 0 }]
                  .map((event) => `${JSON.stringify(event)}\n`)
                  .join(""),
              );
          });
        } else {
          response.writeHead(404).end();
        }
      });
    });
    // Without a control plane the server asks `sbx`: never a developer's own.
    writeFakeCli({
      directory: NodePath.join(T3_HOME, "bin"),
      name: "sbx",
      source: "process.exit(1);",
    });

    try {
      await new Promise<void>((resolve) => controlPlane.listen(0, "127.0.0.1", resolve));
      const address = controlPlane.address();
      if (address === null || typeof address === "string") throw new Error("No control plane port");
      await t3.project("Local project");
      const { host, token } = await sandbox.ready;
      const second = makeState(SECOND_HOME);
      workdir = await second.state.project("api");
      const read = await second.state.thread({
        project: workdir,
        title: "Fix the flaky test",
        messages: ["Find why the test is flaky"],
      });
      // Never opened here, so nothing of it is kept on this device.
      const unread = await second.state.thread({
        project: workdir,
        title: "Add retries",
        messages: ["Add retries to the client"],
      });
      listed = { host, environmentId: await runPromise(environmentId(host)) };
      const pathOf = (thread: { readonly threadId: string }) =>
        `/${listed?.environmentId}/${thread.threadId}`;

      await t3.open("/settings/connections");
      const controlPlaneAddress = screen.getByRole("textbox", "Control plane address");
      await controlPlaneAddress.fill(`http://127.0.0.1:${address.port}`);
      await controlPlaneAddress.press("Enter");
      await screen.getByRole("button", "Add environment").tap();
      const dialog = screen.getByRole("dialog", "Add Environment", { exact: true });
      await dialog.getByPlaceholder("backend.example.com").fill(host);
      await dialog.getByPlaceholder("PAIRCODE").fill(token);
      await dialog.getByRole("button", "Add environment").tap();
      await dialog.waitFor({ state: "hidden" });

      // Read again with the control plane set: the sandbox is listed awake, as this connection.
      await app.open(pathOf(read));
      await screen.getByText("first fixture turn complete", { exact: false }).waitFor();

      awake = false;
      await sandbox.stop();
      // Offered once the server has been gone a while, whatever the banner says of it.
      await screen
        .getByRole("button", "Disconnect server", { exact: true })
        .waitFor({ timeout: 45_000 });
      await app.screenshot("sandbox-asleep-read-thread");
      const wake = screen.getByRole("button", "Wake sandbox", { exact: true });
      await expect(wake).toBeVisible();

      // A thread with nothing kept here has no history to show until its sandbox is awake.
      await app.open(pathOf(unread));
      await screen.getByText(`Wake ${SANDBOX} to open this chat.`).waitFor({ timeout: 45_000 });
      await app.screenshot("sandbox-asleep-unread-thread");
      await wake.tap();
      const history = screen.getByText("first fixture turn complete", { exact: false });
      await history.waitFor({ timeout: 45_000 });
      await wake.waitFor({ state: "hidden" });
      await app.screenshot("sandbox-awake");

      // The woken server replays its recording from the start, so the answer reads the same.
      const composer = screen.getByRole("textbox");
      await composer.fill("Now fix it");
      await composer.press("Enter");
      await expect(history.nth(1)).toBeVisible({ timeout: 45_000 });
      await app.screenshot("sandbox-awake-answered");
    } finally {
      await sandbox.stop();
      controlPlane.close();
    }
  },
);
