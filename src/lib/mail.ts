import { siteUrl } from "./labels";

/**
 * Invio email tramite Resend (https://resend.com). Se RESEND_API_KEY o MAIL_FROM mancano
 * non invia nulla: l'app funziona lo stesso, senza notifiche.
 */
export async function sendMail(to: string | null | undefined, subject: string, text: string, path?: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  if (!key || !from || !to) return;
  const body = path ? `${text}\n\n${siteUrl()}${path}` : text;
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to, subject, text: body }),
    });
  } catch {
    // una notifica non inviata non deve bloccare il lavoro
  }
}
