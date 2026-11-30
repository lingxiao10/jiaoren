import { Credentials } from './Credentials';

// 与飞写成套使用的支付凭据：商户号 + V2 key + 公众号 appId/secret；PayPal clientId/secret
export class PayCredentials {
  static wechat() {
    return {
      gzhAppId: Credentials.env('JIAOREN_WECHAT_GZH_APPID', 'payment', 'AppConfig.PAYMENT.WECHAT.gzhAppId'),
      gzhSecret: Credentials.env('JIAOREN_WECHAT_GZH_SECRET', 'payment', 'AppConfig.PAYMENT.WECHAT.gzhSecret'),
      mchId: Credentials.env('JIAOREN_WECHATPAY_MCH_ID', 'payment', 'AppConfig.PAYMENT.WECHAT.mchId'),
      v2Key: Credentials.env('JIAOREN_WECHATPAY_V2_KEY', 'payment', 'AppConfig.PAYMENT.WECHAT.v2Key'),
    };
  }
  static paypal() {
    return {
      clientId: Credentials.env('JIAOREN_PAYPAL_CLIENT_ID', 'payment', 'AppConfig.PAYMENT.PAYPAL.clientId'),
      clientSecret: Credentials.env('JIAOREN_PAYPAL_CLIENT_SECRET', 'payment', 'AppConfig.PAYMENT.PAYPAL.clientSecret'),
      apiBase: Credentials.env('JIAOREN_PAYPAL_API_BASE', 'payment', 'AppConfig.PAYMENT.PAYPAL.apiBase') || 'https://api-m.paypal.com',
    };
  }
}
