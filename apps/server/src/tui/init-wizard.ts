import { deriveWebAuthn, WEBAUTHN_RP_NAME } from "@larness/shared";
import { InitApplyParamsSchema } from "../ipc/protocol.js";

export class TuiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TuiError";
  }
}

export interface InitWizardAnswers {
  host: string;
  port: string;
}

export function buildInitRequest(answers: InitWizardAnswers) {
  const port = Number(answers.port.trim());
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new TuiError("端口必须是 1-65535 的整数");
  const parsed = InitApplyParamsSchema.required({
    host: true,
    port: true,
  }).safeParse({
    host: answers.host.trim(),
    port,
  });
  if (!parsed.success) throw new TuiError("监听地址或端口不合法；监听地址不能为空");
  const params = parsed.data;
  const webAuthn = deriveWebAuthn({ port: params.port }, WEBAUTHN_RP_NAME);
  return {
    params,
    origin: webAuthn.origin,
    rpId: webAuthn.rpId,
    passkeyEnabled: webAuthn.enabled,
    warning: null,
  };
}
