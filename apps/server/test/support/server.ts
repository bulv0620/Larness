import { startServer } from "../../src/bootstrap/start.js";
import { connectIpc } from "../../src/ipc/client.js";
import type { ProviderResolver } from "../../src/modules/agent/turnRunner.js";
import type { DeepSeekCatalogFetcher } from "../../src/modules/models/catalog.js";
import type { WebSearchService } from "../../src/modules/web-search/service.js";
import { createLogSink, getFreePort, testConfig, writeConfig } from "../helpers.js";
import { createSoftwareAuthenticator, registrationResponse } from "../webauthn/authenticator.js";

function cookieValue(header: string, name: string): string {
  return new RegExp(`${name}=([^;]+)`).exec(header)?.[1] ?? "";
}

function setCookieHeader(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value.join("; ") : (value ?? "");
}

export interface AuthorizedServer {
  running: Awaited<ReturnType<typeof startServer>>;
  client: Awaited<ReturnType<typeof connectIpc>>;
  port: number;
  origin: string;
  cookie: string;
  csrf: string;
}

export async function startAuthorizedServer(
  dir: string,
  options: {
    turnRunner?: boolean;
    titleSummarizer?: boolean;
    providerResolver?: ProviderResolver;
    catalogFetcher?: DeepSeekCatalogFetcher;
    webSearchService?: WebSearchService;
    preview?: { enabled: boolean; port?: number };
    env?: NodeJS.ProcessEnv;
  } = {},
): Promise<AuthorizedServer> {
  if (options.preview) {
    await writeConfig(dir, testConfig({ preview: options.preview }));
  }
  const port = await getFreePort();
  const origin = `http://localhost:${port}`;
  const running = await startServer({
    env: { LARNESS_DATA_DIR: dir, LARNESS_PORT: String(port), ...options.env },
    logDestination: createLogSink().stream,
    turnRunner: options.turnRunner ?? false,
    titleSummarizer: options.titleSummarizer ?? true,
    ...(options.providerResolver === undefined
      ? {}
      : { providerResolver: options.providerResolver }),
    ...(options.catalogFetcher === undefined ? {} : { catalogFetcher: options.catalogFetcher }),
    ...(options.webSearchService === undefined
      ? {}
      : { webSearchService: options.webSearchService }),
  });
  const client = await connectIpc({ dataDir: dir, client: "tui" });

  await client.request("init.apply", {
    host: "127.0.0.1",
    port,
    channel: "stable",
  });

  const session = await registerPasskeySession(running, origin, client);

  return {
    running,
    client,
    port,
    origin,
    cookie: session.cookie,
    csrf: session.csrf,
  };
}

export async function registerPasskeySession(
  running: Awaited<ReturnType<typeof startServer>>,
  origin: string,
  client: Pick<Awaited<ReturnType<typeof connectIpc>>, "request">,
): Promise<{ cookie: string; csrf: string; deviceId: string }> {
  const created = (
    await running.app.inject({
      method: "POST",
      url: "/api/pairing/requests",
      headers: { origin },
      payload: {},
    })
  ).json() as { requestId: string; pollToken: string };
  const approved = (await client.request("pairing.approve", {
    requestId: created.requestId,
    accessConfirmation: { origin, accessKind: "localhost", bindingRevision: 0 },
  })) as { code: string };
  const redeem = await running.app.inject({
    method: "POST",
    url: "/api/pairing/redeem",
    headers: { origin, "x-pairing-token": created.pollToken },
    payload: { requestId: created.requestId, code: approved.code },
  });
  const enrollmentCookie = `larness_enrollment=${cookieValue(
    setCookieHeader(redeem.headers["set-cookie"]),
    "larness_enrollment",
  )}`;
  const optionsResponse = await running.app.inject({
    method: "POST",
    url: "/api/webauthn/registration/options",
    headers: { origin, cookie: enrollmentCookie },
  });
  const options = optionsResponse.json() as {
    challengeId: string;
    options: { challenge: string };
  };
  const authenticator = createSoftwareAuthenticator();
  const verified = await running.app.inject({
    method: "POST",
    url: "/api/webauthn/registration/verify",
    headers: { origin, cookie: enrollmentCookie },
    payload: {
      challengeId: options.challengeId,
      response: registrationResponse(authenticator, {
        challenge: options.options.challenge,
        origin,
        rpId: "localhost",
      }),
    },
  });
  const verifiedCookie = setCookieHeader(verified.headers["set-cookie"]);
  const body = verified.json() as {
    csrfToken: string;
    clientSessionId: string;
    deviceId: string;
  };
  return {
    cookie: `larness_session=${cookieValue(verifiedCookie, "larness_session")}`,
    csrf: body.csrfToken,
    deviceId: body.deviceId,
  };
}

export async function stopAuthorizedServer(started: AuthorizedServer): Promise<void> {
  started.client.close();
  await started.running.shutdown("test");
}
