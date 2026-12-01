import type express from 'express';

// These former checkout routes also cover old payment links and order polling.
export function payRoutes(app: express.Express): void {
  const disabled = (_req: express.Request, res: express.Response) => {
    res.status(410).json({ ok: false, code: 'BILLING_DISABLED', msg: 'BILLING_DISABLED' });
  };
  app.post(['/api/pay/order', '/api/payment/wechat-notify'], disabled);
  app.get(['/api/cashier/order-status', '/api/wallet/recharge-entry', '/api/wallet/paypal-return'], disabled);
}
