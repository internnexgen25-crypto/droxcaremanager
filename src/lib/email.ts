import nodemailer from "nodemailer";
import { getAppUrl, isResendConfigured, isSmtpConfigured } from "@/lib/env";
import { formatIST } from "@/lib/timezone";

export interface EmailDispatchPayload {
  to: string;
  subject: string;
  title: string;
  message: string;
  eyebrow?: string;
  otpCode?: string;
  ctaLabel?: string;
  priorityBadge?: {
    label: string;
    color: string;
    bg: string;
  };
  meta?: { label: string; value: string }[];
  actionPath?: string | null;
}

export interface EmailDispatchResult {
  sent: boolean;
  provider: "smtp" | "resend" | "disabled";
  error?: string;
}

/**
 * Sends a Droxcare-branded notification email.
 * Automatically prefers Gmail/Workspace SMTP App Password when SMTP_USER & SMTP_PASS are set,
 * and falls back to Resend API if RESEND_API_KEY is configured.
 */
export async function sendNotificationEmail(
  payload: EmailDispatchPayload
): Promise<EmailDispatchResult> {
  const html = renderDroxcareEmailHtml(payload);
  const otpTextLine = payload.otpCode ? `\n\nVerification Code (OTP): ${payload.otpCode}\n` : "\n\n";
  const text = `${payload.title}${otpTextLine}${payload.message}\n\nOpen: ${resolveActionUrl(payload.actionPath)}`;
  const from =
    process.env.EMAIL_FROM ||
    (process.env.SMTP_USER
      ? `Droxcare Manager Portal <${process.env.SMTP_USER}>`
      : "Droxcare Manager Portal <notifications@droxcare.com>");

  if (isSmtpConfigured()) {
    const host = process.env.SMTP_HOST || "smtp.gmail.com";
    const port = Number(process.env.SMTP_PORT || 465);
    const secure =
      process.env.SMTP_SECURE !== undefined
        ? process.env.SMTP_SECURE === "true"
        : port === 465;

    try {
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: {
          user: process.env.SMTP_USER!.trim(),
          pass: process.env.SMTP_PASS!.replace(/\s+/g, ""),
        },
      });

      await transporter.sendMail({
        from,
        to: payload.to,
        subject: payload.subject,
        text,
        html,
      });

      return { sent: true, provider: "smtp" };
    } catch (err) {
      return {
        sent: false,
        provider: "smtp",
        error: err instanceof Error ? err.message : "SMTP delivery failed",
      };
    }
  }

  if (isResendConfigured()) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [payload.to],
          subject: payload.subject,
          text,
          html,
        }),
      });

      if (!res.ok) {
        const body = await res.text();
        return { sent: false, provider: "resend", error: body };
      }

      return { sent: true, provider: "resend" };
    } catch (err) {
      return {
        sent: false,
        provider: "resend",
        error: err instanceof Error ? err.message : "Resend delivery failed",
      };
    }
  }

  return {
    sent: false,
    provider: "disabled",
    error: "Configure SMTP_USER & SMTP_PASS (App Password) or RESEND_API_KEY in .env.local.",
  };
}

function resolveActionUrl(actionPath?: string | null): string {
  if (!actionPath) return getAppUrl();
  if (actionPath.startsWith("http")) return actionPath;
  return `${getAppUrl()}${actionPath.startsWith("/") ? "" : "/"}${actionPath}`;
}

export function renderDroxcareEmailHtml(payload: EmailDispatchPayload): string {
  const actionUrl = resolveActionUrl(payload.actionPath);
  const eyebrow = payload.eyebrow || "EXECUTIVE WORKSPACE ALERT";
  const ctaLabel = payload.ctaLabel || "Open in Droxcare Manager Portal";
  const sentAt = formatIST(new Date(), "dd MMM yyyy, hh:mm a");

  const priorityHtml = payload.priorityBadge
    ? `<span style="display:inline-block;margin-left:8px;padding:4px 11px;border-radius:999px;font-size:10px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;background:${escapeHtml(payload.priorityBadge.bg)};color:${escapeHtml(payload.priorityBadge.color)};border:1px solid ${escapeHtml(payload.priorityBadge.color)}44;vertical-align:middle;">${escapeHtml(payload.priorityBadge.label)}</span>`
    : "";

  const otpHtml = payload.otpCode
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0 24px 0;background:linear-gradient(135deg,#FFF7F2 0%,#FFEFE5 100%);border:1.5px solid #FF8A47;border-radius:14px;">
        <tr>
          <td align="center" style="padding:20px 16px;">
            <div style="font-size:10px;font-weight:800;letter-spacing:0.18em;text-transform:uppercase;color:#C94500;margin-bottom:8px;">
              ONE-TIME VERIFICATION CODE (VALID 10 MIN)
            </div>
            <div style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:32px;font-weight:900;letter-spacing:0.32em;color:#121214;padding-left:0.32em;">
              ${escapeHtml(payload.otpCode)}
            </div>
            <div style="font-size:11px;color:#71717A;margin-top:8px;">
              Never share this code with anyone. Droxcare staff will never ask for your OTP.
            </div>
          </td>
        </tr>
      </table>`
    : "";

  const metaRowsHtml =
    payload.meta && payload.meta.length > 0
      ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:22px 0 26px 0;background:#F8F9FA;border:1px solid #E5E7EB;border-radius:12px;overflow:hidden;">
          <tr>
            <td colspan="2" style="background:#F1F3F5;padding:9px 16px;font-size:10px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#52525B;border-bottom:1px solid #E5E7EB;">
              Summary Details
            </td>
          </tr>
          ${payload.meta
            .map(
              (item, idx) => `
              <tr>
                <td style="padding:11px 16px;font-size:12px;font-weight:600;color:#6B7280;width:36%;${idx > 0 ? "border-top:1px solid #ECEEF2;" : ""}">${escapeHtml(item.label)}</td>
                <td style="padding:11px 16px;font-size:12px;font-weight:700;color:#121214;${idx > 0 ? "border-top:1px solid #ECEEF2;" : ""}">${escapeHtml(item.value)}</td>
              </tr>`
            )
            .join("")}
        </table>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${escapeHtml(payload.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#F3F4F6;font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#121214;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:linear-gradient(180deg,#F4F5F7 0%,#E9ECEF 100%);padding:40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:18px;overflow:hidden;box-shadow:0 16px 40px rgba(18,18,20,0.10);">
          <!-- Vivid Top Signal Accent -->
          <tr>
            <td style="height:5px;background:linear-gradient(90deg,#FF5800 0%,#FF8A47 50%,#FFAC80 100%);font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- Executive Plum-Black Brand Banner -->
          <tr>
            <td style="background:linear-gradient(135deg,#1B1319 0%,#261A22 65%,#341E19 100%);padding:26px 32px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td valign="middle">
                    <table role="presentation" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="padding-right:13px;" valign="middle">
                          <div style="width:38px;height:38px;border-radius:10px;background:linear-gradient(135deg,#FF5800 0%,#FF8A47 100%);text-align:center;line-height:38px;color:#FFFFFF;font-weight:900;font-size:20px;letter-spacing:-0.04em;box-shadow:0 4px 12px rgba(255,88,0,0.35);">D</div>
                        </td>
                        <td valign="middle">
                          <div style="color:#FFFFFF;font-weight:800;font-size:18px;letter-spacing:-0.02em;line-height:1.1;">Droxcare</div>
                          <div style="color:#FFAC80;font-weight:700;font-size:10px;letter-spacing:0.16em;text-transform:uppercase;margin-top:3px;">Manager Portal</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;padding:5px 11px;border-radius:999px;background:rgba(255,255,255,0.09);border:1px solid rgba(255,172,128,0.28);color:#F4F4F5;font-size:10px;font-weight:600;letter-spacing:0.03em;">
                      ${escapeHtml(sentAt)} IST
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Card Body -->
          <tr>
            <td style="padding:34px 32px 28px 32px;">
              <!-- Eyebrow & Priority Pill -->
              <div style="margin-bottom:14px;">
                <span style="display:inline-block;padding:4px 11px;border-radius:999px;background:#FFF2EA;border:1px solid #FFAC80;font-size:10px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#C94500;vertical-align:middle;">
                  ${escapeHtml(eyebrow)}
                </span>
                ${priorityHtml}
              </div>

              <h1 style="margin:0 0 12px 0;font-size:23px;font-weight:800;line-height:1.26;letter-spacing:-0.025em;color:#121214;">
                ${escapeHtml(payload.title)}
              </h1>

              <p style="margin:0 0 18px 0;font-size:14.5px;line-height:1.68;color:#3F3F46;">
                ${escapeHtml(payload.message)}
              </p>

              ${otpHtml}
              ${metaRowsHtml}

              <!-- Primary Action CTA -->
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:4px;">
                <tr>
                  <td style="border-radius:10px;background:#FF5800;box-shadow:0 6px 16px rgba(255,88,0,0.28);">
                    <a href="${escapeHtml(actionUrl)}" target="_blank" style="display:inline-block;padding:14px 28px;color:#FFFFFF;text-decoration:none;font-size:13.5px;font-weight:700;letter-spacing:0.01em;">
                      ${escapeHtml(ctaLabel)} &rarr;
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Fallback Direct Link Box -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:26px;background:#FAFAFA;border:1px dashed #D4D4D8;border-radius:10px;">
                <tr>
                  <td style="padding:12px 15px;font-size:11.5px;line-height:1.55;color:#71717A;">
                    <strong style="color:#3F3F46;">Direct portal link:</strong><br />
                    <a href="${escapeHtml(actionUrl)}" style="color:#FF5800;text-decoration:none;word-break:break-all;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;">${escapeHtml(actionUrl)}</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Dark Branded Footer -->
          <tr>
            <td style="background:#121214;padding:20px 32px;border-top:1px solid #27272A;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size:11.5px;color:#E4E4E7;">
                    <strong style="color:#FFFFFF;">Droxcare</strong> <span style="color:#FF5800;">&bull;</span> Manager Portal
                  </td>
                  <td align="right" style="font-size:11px;color:#A1A1AA;">
                    Asia/Kolkata (IST) &middot; Automated alert
                  </td>
                </tr>
                <tr>
                  <td colspan="2" style="padding-top:8px;font-size:10.5px;color:#71717A;">
                    Sent securely from your Droxcare executive workspace. Manage your alert preferences anytime in Settings.
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function escapeHtml(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
