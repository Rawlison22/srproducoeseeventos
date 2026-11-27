import type { VercelRequest, VercelResponse } from '@vercel/node';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Método não permitido' });
  }

  const accessToken = process.env.MP_ACCESS_TOKEN;
  if (!accessToken) {
    return res.status(500).json({ error: 'MP_ACCESS_TOKEN não configurado.' });
  }

  const paymentId = String(req.query.paymentId || '').trim();
  if (!paymentId) {
    return res.status(400).json({ error: 'paymentId obrigatório.' });
  }

  try {
    const mpResponse = await fetch(
      `https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    const data = await mpResponse.json();
    if (!mpResponse.ok) {
      return res.status(mpResponse.status).json({
        error: 'Erro ao consultar pagamento',
        details: data,
      });
    }

    return res.status(200).json({
      paymentId: String(data.id),
      status: data.status, // 'pending' | 'approved' | 'rejected' | 'cancelled'
      statusDetail: data.status_detail || '',
      transactionAmount: data.transaction_amount,
    });
  } catch (err: any) {
    return res.status(500).json({
      error: 'Falha ao verificar status do Pix',
      details: err?.message || String(err),
    });
  }
}
