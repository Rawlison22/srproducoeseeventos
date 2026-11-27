import type { VercelRequest, VercelResponse } from '@vercel/node';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido' });
  }

  const accessToken = process.env.MP_ACCESS_TOKEN;
  if (!accessToken) {
    return res.status(500).json({ error: 'MP_ACCESS_TOKEN não configurado no servidor.' });
  }

  try {
    const {
      amount,
      description,
      payerEmail,
      payerFirstName,
      payerLastName,
      externalReference,
    } = req.body || {};

    const numericAmount = Number(Number(amount || 0).toFixed(2));
    if (!numericAmount || numericAmount <= 0) {
      return res.status(400).json({ error: 'Valor inválido para gerar Pix.' });
    }

    const host = req.headers['x-forwarded-host'] || req.headers.host;
    const protocol = req.headers['x-forwarded-proto'] || 'https';
    const notificationUrl = host
      ? `${protocol}://${host}/api/mercadopago/webhook`
      : undefined;

    const idempotencyKey = `${externalReference || 'pix'}-${Date.now()}`;

    const mpResponse = await fetch('https://api.mercadopago.com/v1/payments', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        transaction_amount: numericAmount,
        description: description || 'Pedido SR Produções e Eventos',
        payment_method_id: 'pix',
        external_reference: externalReference || undefined,
        notification_url: notificationUrl,
        payer: {
          email: payerEmail || 'cliente@srproducoes.com.br',
          first_name: payerFirstName || 'Cliente',
          last_name: payerLastName || 'SR',
        },
      }),
    });

    const data = await mpResponse.json();

    if (!mpResponse.ok) {
      return res.status(mpResponse.status).json({
        error: 'Erro ao criar cobrança Pix no Mercado Pago',
        details: data,
      });
    }

    const txData = data?.point_of_interaction?.transaction_data;

    return res.status(200).json({
      paymentId: String(data.id),
      status: data.status,
      qrCode: txData?.qr_code || '',
      qrCodeBase64: txData?.qr_code_base64 || '',
      ticketUrl: txData?.ticket_url || '',
      expiresAt: data.date_of_expiration || null,
    });
  } catch (err: any) {
    return res.status(500).json({
      error: 'Falha interna ao comunicar com o Mercado Pago',
      details: err?.message || String(err),
    });
  }
}
