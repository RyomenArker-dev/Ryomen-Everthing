import type { WhatsAppTemplateMessage } from "./templates/whatsapp";
import type { RenderedEmail } from "./templates/types";

export interface SendResult {
  ok: boolean;
  provider: string;
  providerMessageId?: string;
  /** "simulated" = demo/dev transport that never contacts a provider. */
  simulated?: boolean;
  error?: string;
  retryable?: boolean;
}

export interface EmailTransport {
  name: string;
  send(input: { to: string; email: RenderedEmail; idempotencyKey: string; unsubscribeUrl?: string }): Promise<SendResult>;
}

export interface WhatsAppTransport {
  name: string;
  send(input: { to: string; message: WhatsAppTemplateMessage; idempotencyKey: string }): Promise<SendResult>;
}

type Fetch = typeof fetch;

function retryableStatus(status: number) {
  return status === 429 || status >= 500;
}

/** Resend REST API: https://resend.com/docs/api-reference/emails/send-email */
export function resendTransport(apiKey: string, from: string, fetcher: Fetch = fetch): EmailTransport {
  return {
    name: "resend",
    async send({ to, email, idempotencyKey, unsubscribeUrl }) {
      const headers: Record<string, string> = {};
      if (unsubscribeUrl) {
        // RFC 8058 one-click: mail clients POST to this URL (the page itself needs a click).
        headers["List-Unsubscribe"] = `<${unsubscribeUrl.replace("/unsubscribe?", "/api/unsubscribe?")}>`;
        headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
      }
      try {
        const res = await fetcher("https://api.resend.com/emails", {
          method: "POST",
          headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json", "idempotency-key": idempotencyKey.slice(0, 256) },
          body: JSON.stringify({ from, to: [to], subject: email.subject, html: email.html, text: email.text, headers }),
          signal: AbortSignal.timeout(15_000),
        });
        const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
        if (!res.ok) return { ok: false, provider: "resend", error: `${res.status} ${body.name ?? ""} ${body.message ?? ""}`.trim(), retryable: retryableStatus(res.status) };
        return { ok: true, provider: "resend", providerMessageId: body.id };
      } catch (error) {
        return { ok: false, provider: "resend", error: (error as Error).message, retryable: true };
      }
    },
  };
}

/** Meta WhatsApp Cloud API: POST /{phone-number-id}/messages with a template. */
export function whatsappCloudTransport(accessToken: string, phoneNumberId: string, fetcher: Fetch = fetch, apiVersion = "v21.0"): WhatsAppTransport {
  return {
    name: "whatsapp_cloud",
    async send({ to, message }) {
      const components: Record<string, unknown>[] = [
        { type: "body", parameters: message.bodyParams.map((text) => ({ type: "text", text })) },
      ];
      if (message.buttonParam) components.push({ type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: message.buttonParam }] });
      try {
        const res = await fetcher(`https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`, {
          method: "POST",
          headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: to.replace(/^\+/, ""),
            type: "template",
            template: { name: message.name, language: { code: message.language }, components },
          }),
          signal: AbortSignal.timeout(15_000),
        });
        const body = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string; code?: number } };
        if (!res.ok) return { ok: false, provider: "whatsapp_cloud", error: `${res.status} ${body.error?.code ?? ""} ${body.error?.message ?? ""}`.trim(), retryable: retryableStatus(res.status) };
        return { ok: true, provider: "whatsapp_cloud", providerMessageId: body.messages?.[0]?.id };
      } catch (error) {
        return { ok: false, provider: "whatsapp_cloud", error: (error as Error).message, retryable: true };
      }
    },
  };
}

/** Development/demo transports: record what WOULD be sent; contact nobody. */
export const simulatedEmail: EmailTransport = {
  name: "simulated_email",
  async send({ idempotencyKey }) {
    return { ok: true, provider: "simulated_email", providerMessageId: `sim_${idempotencyKey.slice(4, 16)}`, simulated: true };
  },
};
export const simulatedWhatsApp: WhatsAppTransport = {
  name: "simulated_whatsapp",
  async send({ idempotencyKey }) {
    return { ok: true, provider: "simulated_whatsapp", providerMessageId: `sim_${idempotencyKey.slice(4, 16)}`, simulated: true };
  },
};
