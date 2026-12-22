import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { connectIpc } from "../apps/server/src/ipc/client.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const dataDir = readFileSync(path.join(root, "test-results", "e2e-data-dir"), "utf8").trim();
const [command, ...args] = process.argv.slice(2);
const client = await connectIpc({ dataDir, client: "e2e" });

try {
  if (command === "approve") {
    const [requestId] = args;

    if (requestId === undefined || args.length > 1) {
      throw new Error("usage: approve <requestId>");
    }

    const listed = (await client.request("pairing.list", { status: "pending" })) as {
      requests: Array<{
        requestId: string;
        clientOrigin: string | null;
        accessKind: string;
        bindingRevision: number;
      }>;
    };
    const item = listed.requests.find((entry) => entry.requestId === requestId);
    if (item === undefined || item.clientOrigin === null) {
      throw new Error("pairing request not found");
    }

    console.log(
      JSON.stringify(
        await client.request("pairing.approve", {
          requestId,
          accessConfirmation: {
            origin: item.clientOrigin,
            accessKind: item.accessKind,
            bindingRevision: item.bindingRevision,
          },
        }),
      ),
    );
  } else if (command === "pruneDevices") {
    if (args.length > 0) {
      throw new Error("usage: pruneDevices");
    }

    // Tests each create a fresh virtual authenticator, so passkeys from earlier tests
    // cannot be used again. Revoking them keeps registration options below Chromium's
    // 64-entry excludeCredentials limit across the shared E2E server run.
    const listed = (await client.request("devices.list")) as {
      devices: Array<{
        id: string;
        revokedAt: number | null;
        credentials: Array<{ id: string; revokedAt: number | null }>;
      }>;
    };
    let revoked = 0;

    for (const device of listed.devices) {
      if (device.revokedAt !== null) continue;
      for (const credential of device.credentials) {
        if (credential.revokedAt !== null) continue;
        await client.request("devices.revoke", {
          deviceId: device.id,
          credentialId: credential.id,
        });
        revoked += 1;
      }
    }

    console.log(JSON.stringify({ revoked }));
  } else if (command === "devices") {
    console.log(JSON.stringify(await client.request("devices.list")));
  } else if (command === "revoke") {
    const [deviceId, credentialId] = args;

    if (deviceId === undefined || credentialId === undefined || args.length > 2) {
      throw new Error("usage: revoke <deviceId> <credentialId>");
    }

    console.log(JSON.stringify(await client.request("devices.revoke", { deviceId, credentialId })));
  } else if (command === "sessions") {
    console.log(JSON.stringify(await client.request("sessions.list")));
  } else {
    throw new Error(`unknown command: ${command}`);
  }
} finally {
  client.close();
}
