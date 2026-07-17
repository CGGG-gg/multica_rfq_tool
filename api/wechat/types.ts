/** 微信 OAuth 2.0 — 通过 code 换取 access_token 的响应 */
export type WechatTokenResponse = {
  access_token: string;
  expires_in: number;
  refresh_token: string;
  openid: string;
  scope: string;
  unionid?: string;
};

/** 微信用户信息 */
export type WechatUserInfo = {
  openid: string;
  nickname: string;
  sex: number;
  province: string;
  city: string;
  country: string;
  headimgurl: string;
  privilege: string[];
  unionid?: string;
};

export type SessionPayload = {
  openId: string;
  unionId?: string;
  loginType: "wechat";
};
