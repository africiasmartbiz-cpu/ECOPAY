import crypto from "node:crypto";
import nodemailer from "nodemailer";

const RESEND_API_ENDPOINT = "https://api.resend.com/emails";
const VERIFICATION_TTL_HOURS = 24;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getSmtpConfig() {
  const user = (process.env.SMTP_USER || "").trim();
  // Strip spaces in Google 16-char App Passwords (e.g. "abcd efgh ijkl mnop")
  const pass = (process.env.SMTP_PASS || "").replace(/\s+/g, "").trim();
  const host = (process.env.SMTP_HOST || "smtp.gmail.com").trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const secure =
    process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE === "true"
      : port === 465;
  const from = (process.env.SMTP_FROM || "").trim() || (user ? `ECO & FRAIS <${user}>` : "");

  return { user, pass, host, port, secure, from };
}

export function isSmtpConfigured(): boolean {
  const { user, pass } = getSmtpConfig();
  return Boolean(user && pass);
}

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim().length > 0);
}

export function isEmailServiceConfigured(): boolean {
  return isSmtpConfigured() || isResendConfigured();
}

export function getActiveEmailProvider(): "smtp" | "resend" | "none" {
  if (isSmtpConfigured()) return "smtp";
  if (isResendConfigured()) return "resend";
  return "none";
}

export function hashEmailVerificationToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken.trim()).digest("hex");
}

export function generateEmailVerificationToken(): {
  rawToken: string;
  tokenHash: string;
  expiresAt: Date;
} {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashEmailVerificationToken(rawToken);
  const expiresAt = new Date(Date.now() + VERIFICATION_TTL_HOURS * 60 * 60 * 1000);
  return { rawToken, tokenHash, expiresAt };
}

export function resolveAppBaseUrl(request?: Request): string {
  const envUrl = (process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/+$/, "");
  if (envUrl && /^https?:\/\//i.test(envUrl) && !envUrl.includes("localhost")) {
    return envUrl;
  }
  if (request) {
    try {
      const origin = new URL(request.url).origin;
      if (origin && /^https?:\/\//i.test(origin)) {
        return origin.replace(/\/+$/, "");
      }
    } catch {
      // Fallback below
    }
  }
  return envUrl || "https://ecopay-kw04.netlify.app";
}

export interface SendConfirmationEmailResult {
  ok: boolean;
  provider?: "smtp" | "resend";
  messageId?: string;
  error?: string;
  isSandboxRestriction?: boolean;
}

function buildConfirmationEmailContent(params: {
  fullName: string;
  schoolName: string;
  confirmUrl: string;
  denyUrl: string;
}) {
  const safeName = escapeHtml(params.fullName || "Promoteur");
  const safeSchool = escapeHtml(params.schoolName || "votre établissement");
  const safeConfirmUrl = escapeHtml(params.confirmUrl);
  const safeDenyUrl = escapeHtml(params.denyUrl);

  const subject = `Confirmez la création de votre compte ECO & FRAIS — ${params.schoolName}`;

  const text = [
    `Bonjour ${params.fullName},`,
    "",
    `Une demande de création de compte établissement pour « ${params.schoolName} » vient d'être effectuée sur ECO & FRAIS avec cette adresse e-mail.`,
    "",
    "Est-ce bien vous ?",
    `• Oui, c'est bien moi — Confirmer mon compte : ${params.confirmUrl}`,
    `• Non, ce n'est pas moi — Annuler cette inscription : ${params.denyUrl}`,
    "",
    `Ce lien de confirmation expire dans ${VERIFICATION_TTL_HOURS} heures.`,
    "",
    "Si vous n'êtes pas à l'origine de cette demande, cliquez sur le lien d'annulation ou ignorez simplement cet e-mail.",
    "",
    "— L'équipe ECO & FRAIS (Eco~frais)"
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f4f3fa;font-family:Arial,Helvetica,sans-serif;color:#1e293b;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 8px 24px rgba(30,20,62,0.06);">
            <tr>
              <td style="background:#1E143E;padding:24px 32px;text-align:center;">
                <span style="display:inline-block;font-size:20px;font-weight:900;color:#ffffff;letter-spacing:0.3px;">ECO &amp; FRAIS</span>
                <div style="font-size:11px;color:#cbd5e1;margin-top:4px;">Plateforme de Gestion Scolaire &amp; Écolages</div>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <h1 style="margin:0 0 12px;font-size:20px;color:#1E143E;">Est-ce bien vous ?</h1>
                <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">
                  Bonjour <strong>${safeName}</strong>,
                </p>
                <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">
                  Une demande de création de compte établissement pour <strong>« ${safeSchool} »</strong> vient d'être effectuée avec votre adresse e-mail. Pour activer votre accès, veuillez confirmer qu'il s'agit bien de vous :
                </p>

                <div style="text-align:center;margin:28px 0;">
                  <a href="${safeConfirmUrl}" style="display:inline-block;padding:14px 28px;background:#059669;color:#ffffff;text-decoration:none;font-size:14px;font-weight:bold;border-radius:12px;">
                    Oui, c'est bien moi — Confirmer mon compte
                  </a>
                </div>

                <div style="text-align:center;margin:0 0 24px;">
                  <a href="${safeDenyUrl}" style="display:inline-block;padding:10px 18px;background:#fef2f2;color:#b91c1c;border:1px solid #fecaca;text-decoration:none;font-size:12px;font-weight:bold;border-radius:10px;">
                    Non, ce n'est pas moi — Annuler cette inscription
                  </a>
                </div>

                <p style="margin:0 0 12px;font-size:12px;line-height:1.5;color:#64748b;">
                  Ce lien est valable pendant <strong>${VERIFICATION_TTL_HOURS} heures</strong>. Tant que vous n'avez pas confirmé, la connexion au tableau de bord reste bloquée par sécurité.
                </p>
                <p style="margin:0;font-size:11px;line-height:1.5;color:#94a3b8;word-break:break-all;">
                  Si le bouton ne s'ouvre pas, copiez ce lien dans votre navigateur :<br />
                  <a href="${safeConfirmUrl}" style="color:#5D3CF2;">${safeConfirmUrl}</a>
                </p>
              </td>
            </tr>
            <tr>
              <td style="background:#f8fafc;padding:16px 32px;text-align:center;font-size:11px;color:#94a3b8;border-top:1px solid #e2e8f0;">
                © ${new Date().getFullYear()} ECO &amp; FRAIS (Eco~frais) — Sécurité des comptes
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
}

async function sendViaSmtp(
  to: string,
  subject: string,
  html: string,
  text: string
): Promise<SendConfirmationEmailResult> {
  const { user, pass, host, port, secure, from } = getSmtpConfig();

  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000
    });

    const info = await transporter.sendMail({
      from,
      to,
      subject,
      html,
      text
    });

    return { ok: true, provider: "smtp", messageId: info?.messageId };
  } catch (err: any) {
    console.error("[email-service] SMTP error:", err?.code, err?.responseCode, err?.message);
    const isAuthError = err?.code === "EAUTH" || err?.responseCode === 535;
    return {
      ok: false,
      provider: "smtp",
      error: isAuthError
        ? "Échec d'authentification SMTP Gmail. Vérifiez SMTP_USER et le mot de passe d'application Google (16 caractères) dans la configuration serveur."
        : `Impossible d'envoyer l'e-mail de confirmation via SMTP (${err?.code || err?.message || "erreur réseau"}).`
    };
  }
}

async function sendViaResend(
  to: string,
  subject: string,
  html: string,
  text: string
): Promise<SendConfirmationEmailResult> {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  const fromEmail =
    (process.env.RESEND_FROM_EMAIL || "").trim() || "ECO & FRAIS <onboarding@resend.dev>";

  try {
    const response = await fetch(RESEND_API_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [to],
        subject,
        html,
        text
      })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const apiMsg = String(data?.message || data?.error || `HTTP ${response.status}`);
      const isSandboxRestriction =
        response.status === 403 &&
        (apiMsg.toLowerCase().includes("only send testing emails") ||
          apiMsg.toLowerCase().includes("verify a domain"));

      console.error("[email-service] Resend error:", response.status, apiMsg);

      return {
        ok: false,
        provider: "resend",
        isSandboxRestriction,
        error: isSandboxRestriction
          ? "En mode test Resend (sans domaine vérifié), les e-mails ne peuvent être envoyés qu'à l'adresse propriétaire du compte Resend. Configurez SMTP Gmail ou vérifiez un domaine dans Resend."
          : `Impossible d'envoyer l'e-mail de confirmation (${apiMsg}).`
      };
    }

    return { ok: true, provider: "resend", messageId: data?.id };
  } catch (err: any) {
    console.error("[email-service] Resend fetch failed:", err);
    return {
      ok: false,
      provider: "resend",
      error: "Erreur réseau lors de l'envoi de l'e-mail de confirmation."
    };
  }
}

export async function sendAccountConfirmationEmail(params: {
  to: string;
  fullName: string;
  schoolName: string;
  confirmUrl: string;
  denyUrl: string;
}): Promise<SendConfirmationEmailResult> {
  const { subject, html, text } = buildConfirmationEmailContent(params);

  // Priorité à SMTP Gmail (gratuit, sans nom de domaine requis)
  if (isSmtpConfigured()) {
    return await sendViaSmtp(params.to, subject, html, text);
  }

  if (isResendConfigured()) {
    return await sendViaResend(params.to, subject, html, text);
  }

  return {
    ok: false,
    error:
      "Le service d'envoi d'e-mails de confirmation n'est pas encore configuré sur le serveur (SMTP Gmail ou Resend)."
  };
}
