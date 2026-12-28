import "server-only";
import { isPlaceholderEmail } from "@/lib/clients";
import { LEGAL } from "@/lib/legal";
import { siteUrl } from "@/lib/site";

// Envoi des e-mails par l'API de Brevo. Sans BREVO_API_KEY et MAIL_FROM, rien ne part et le reste fonctionne.
export type Mail = {
  to: string;
  subject: string;
  text: string[];
  rows?: [string, string][];
  /** Chemin du site, ex. « /compte ». */
  link?: { label: string; path: string };
};

export const mailEnabled = () => Boolean(process.env.BREVO_API_KEY && process.env.MAIL_FROM);

// Les noms, adresses et demandes viennent des clients : rien n'entre tel quel dans le HTML.
const escape = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Même habillage que les e-mails d'inscription et de mot de passe oublié (supabase/templates) : les deux changent
// ensemble. Des tableaux et des styles en ligne : les messageries ignorent le reste.
const SEA = "#042a33";
const CARD = "#06333d";
const BORDER = "#155260";
const GOLD = "#f0cc42";
const IVORY = "#f6f0df";
const MUTED = "#b4cecd";
const FONT = "Jost,Futura,'Century Gothic',-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

function render({ subject, text, rows = [], link }: Mail) {
  const site = siteUrl();
  const host = new URL(site).host.replace(/^www\./, "");
  const url = link ? `${site}${link.path}` : "";
  const contact = `Une question ? Appelez-nous au ${LEGAL.phone}.`;
  const paragraph = (content: string) => `<p style="margin:0 0 16px;font:16px/1.6 ${FONT};color:${IVORY};">${content}</p>`;
  const row = ([label, value]: [string, string]) =>
    `<tr><td style="padding:10px 16px 10px 0;border-top:1px solid ${BORDER};font:14px/1.5 ${FONT};color:${MUTED};vertical-align:top;white-space:nowrap;">${escape(label)}</td><td align="right" style="padding:10px 0;border-top:1px solid ${BORDER};font:600 14px/1.5 ${FONT};color:${IVORY};">${escape(value)}</td></tr>`;
  const table = rows.length
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 24px;">${rows.map(row).join("")}</table>`
    : "";
  const button = link
    ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center" style="margin:8px auto 24px;"><tr><td align="center" bgcolor="${GOLD}" style="border-radius:999px;background-color:${GOLD};"><a href="${escape(url)}" target="_blank" style="display:inline-block;padding:15px 32px;font:600 16px/1.2 ${FONT};color:#000000;text-decoration:none;border-radius:999px;">${escape(link.label)}</a></td></tr></table>
<p style="margin:0 0 16px;font:13px/1.6 ${FONT};color:${MUTED};">Le bouton ne fonctionne pas ? Copiez ce lien dans votre navigateur :<br/><a href="${escape(url)}" style="color:${MUTED};word-break:break-all;">${escape(url)}</a></p>`
    : "";

  return {
    textContent: [
      ...text,
      rows.map(([k, v]) => `${k} : ${v}`).join("\n"),
      link ? `${link.label} : ${url}` : "",
      contact,
      `${LEGAL.brand} · ${host}`,
    ].filter(Boolean).join("\n\n"),
    htmlContent: `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><meta name="color-scheme" content="dark"/><meta name="supported-color-schemes" content="dark"/><title>${escape(subject)}</title></head>
<body style="margin:0;padding:0;background-color:${SEA};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escape(text[0] ?? subject)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${SEA}" style="background-color:${SEA};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${CARD}" style="max-width:520px;background-color:${CARD};border:1px solid ${BORDER};border-radius:12px;">
<tr><td align="center" bgcolor="${CARD}" style="padding:28px 24px 24px;border-top:4px solid ${GOLD};border-radius:12px 12px 0 0;background-color:${CARD};background-image:linear-gradient(${CARD},${CARD});"><a href="${escape(site)}" target="_blank"><img src="${escape(site)}/logo.png" width="152" height="152" alt="${LEGAL.brand}" style="display:block;width:152px;height:152px;border:0;font:600 20px ${FONT};color:${GOLD};"/></a></td></tr>
<tr><td style="padding:28px 32px 8px;">
<h1 style="margin:0 0 16px;font:500 24px/1.3 ${FONT};color:${IVORY};text-align:center;">${escape(subject)}</h1>
${text.map((line) => paragraph(escape(line))).join("\n")}
${table}
${button}
</td></tr>
<tr><td style="padding:16px 32px 24px;border-top:1px solid ${BORDER};"><p style="margin:0;font:13px/1.5 ${FONT};color:${MUTED};">${escape(contact)}</p></td></tr>
</table>
<p style="margin:16px 0 0;font:12px/1.5 ${FONT};color:${MUTED};">${LEGAL.brand} · <a href="${escape(site)}" style="color:${MUTED};">${escape(host)}</a></p>
</td></tr></table></body></html>`,
  };
}

// Envoi au mieux, comme les notifications : un e-mail qui échoue ne fait jamais échouer une réservation ou un paiement.
export async function sendMail(mail: Mail) {
  // Une fiche client sans adresse porte un identifiant technique, jamais joignable (voir lib/clients.ts).
  if (!mailEnabled() || !mail.to || isPlaceholderEmail(mail.to)) return false;
  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": process.env.BREVO_API_KEY!, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { name: LEGAL.brand, email: process.env.MAIL_FROM },
        to: [{ email: mail.to }],
        replyTo: { email: LEGAL.email },
        subject: mail.subject.replace(/\s+/g, " "),
        ...render(mail),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) console.error("E-mail non envoyé", response.status, (await response.text()).slice(0, 300));
    return response.ok;
  } catch (error) {
    console.error("E-mail non envoyé", error instanceof Error ? error.message : error);
    return false;
  }
}
