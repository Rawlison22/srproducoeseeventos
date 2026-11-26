import type { VercelRequest, VercelResponse } from '@vercel/node';

interface RequestPayload {
  email?: string;
  name?: string;
  confirmUrl?: string;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido' });
  }

  const apiKey = process.env.RESEND_API_KEY;
  const fromEmail =
    process.env.RESEND_FROM_EMAIL || 'SR Produções e Eventos <onboarding@resend.dev>';
  const replyToEmail = process.env.RESEND_REPLY_TO || 'sonhorealizadopee@gmail.com';

  if (!apiKey) {
    return res.status(500).json({ error: 'RESEND_API_KEY não configurada na Vercel' });
  }

  try {
    const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}) as RequestPayload;
    const email = String(body.email || '').trim();
    const name = String(body.name || '').trim();
    const confirmUrl = String(body.confirmUrl || '').trim();

    if (!email || !confirmUrl) {
      return res.status(400).json({ error: 'E-mail e URL de confirmação são obrigatórios' });
    }

    const greeting = name ? `Olá, ${name}!` : 'Olá!';

    const html = `
      <div style="font-family: Arial, sans-serif; background-color: #FAF7FC; padding: 32px 16px; color: #2D223C;">
        <div style="max-width: 480px; margin: 0 auto; background: #ffffff; border-radius: 20px; padding: 28px; border: 1px solid #ede9fe;">
          <h2 style="margin: 0 0 12px; font-size: 20px; color: #6b21a8;">
            SR Produções e Eventos ✨
          </h2>
          <p style="margin: 0 0 12px; font-size: 15px; line-height: 1.5;">
            ${greeting}
          </p>
          <p style="margin: 0 0 22px; font-size: 15px; line-height: 1.5;">
            <strong>Foi você que fez login?</strong><br />
            Clique no botão abaixo para confirmar que este e-mail está correto e validar sua confirmação:
          </p>
          <div style="text-align: center; margin: 24px 0;">
            <a
              href="${confirmUrl}"
              style="display: inline-block; padding: 14px 28px; background: linear-gradient(135deg, #9333ea, #ec4899); color: #ffffff; text-decoration: none; font-weight: bold; font-size: 15px; border-radius: 999px;"
            >
              Sim, fui eu
            </a>
          </div>
          <p style="margin: 20px 0 0; font-size: 12px; color: #6b7280; line-height: 1.4;">
            Caso não tenha sido você, basta ignorar esta mensagem. Você pode continuar navegando normalmente no site.
          </p>
        </div>
      </div>
    `;

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        reply_to: replyToEmail,
        to: [email],
        subject: 'Foi você que fez login? — SR Produções e Eventos',
        html,
      }),
    });

    const data = await resendRes.json();

    if (!resendRes.ok) {
      return res.status(502).json({ error: 'Falha ao enviar e-mail pelo Resend', details: data });
    }

    return res.status(200).json({ ok: true, id: data.id });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro interno ao enviar e-mail' });
  }
}
