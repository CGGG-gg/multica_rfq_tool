import type { Context } from "hono";
import { setCookie } from "hono/cookie";
import * as jose from "jose";
import { env } from "../lib/env";
import { getSessionCookieOptions } from "../lib/cookies";
import { Session } from "@contracts/constants";
import type { WechatTokenResponse, WechatUserInfo } from "./types";
import { findUserByWechatOpenId, upsertWechatUser } from "../queries/users";

/** 微信 OAuth 2.0 网页授权基 URL（开放平台 — 扫码登录） */
const WECHAT_OPEN_AUTH_URL = "https://open.weixin.qq.com/connect/qrconnect";

/** 微信 OAuth 2.0 网页授权基 URL（公众号 — 微信内网页） */
const WECHAT_MP_AUTH_URL =
  "https://open.weixin.qq.com/connect/oauth2/authorize";

/** 用 authorization code 换取 access_token */
async function exchangeCode(code: string): Promise<WechatTokenResponse> {
  const params = new URLSearchParams({
    appid: env.wechatAppId,
    secret: env.wechatAppSecret,
    code,
    grant_type: "authorization_code",
  });

  const resp = await fetch(
    `https://api.weixin.qq.com/sns/oauth2/access_token?${params.toString()}`,
  );

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`WeChat token exchange failed (${resp.status}): ${text}`);
  }

  const data = (await resp.json()) as WechatTokenResponse & {
    errcode?: number;
    errmsg?: string;
  };

  if (data.errcode) {
    throw new Error(
      `WeChat token exchange error [${data.errcode}]: ${data.errmsg}`,
    );
  }

  return data;
}

/** 获取微信用户信息 */
async function getUserInfo(
  accessToken: string,
  openId: string,
): Promise<WechatUserInfo> {
  const params = new URLSearchParams({
    access_token: accessToken,
    openid: openId,
    lang: "zh_CN",
  });

  const resp = await fetch(
    `https://api.weixin.qq.com/sns/userinfo?${params.toString()}`,
  );

  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`WeChat userinfo failed (${resp.status}): ${text}`);
  }

  const data = (await resp.json()) as WechatUserInfo & {
    errcode?: number;
    errmsg?: string;
  };

  if (data.errcode) {
    throw new Error(
      `WeChat userinfo error [${data.errcode}]: ${data.errmsg}`,
    );
  }

  return data;
}

// ── Session JWT ──────────────────────────────────────────────────

const JWT_ALG = "HS256";

async function signSessionToken(payload: {
  openId: string;
  unionId?: string;
}): Promise<string> {
  const secret = new TextEncoder().encode(env.appSecret);
  return new jose.SignJWT({ ...payload, loginType: "wechat" })
    .setProtectedHeader({ alg: JWT_ALG })
    .setIssuedAt()
    .setExpirationTime("1 year")
    .sign(secret);
}

export async function verifyWechatSessionToken(
  token: string,
): Promise<{ openId: string; unionId?: string } | null> {
  try {
    const secret = new TextEncoder().encode(env.appSecret);
    const { payload } = await jose.jwtVerify(token, secret, {
      algorithms: [JWT_ALG],
    });
    if (payload.loginType !== "wechat" || !payload.openId) return null;
    return {
      openId: payload.openId as string,
      unionId: payload.unionId as string | undefined,
    };
  } catch {
    return null;
  }
}

// ── 公开 API ─────────────────────────────────────────────────────

/** 生成微信网页授权 URL */
export function getWechatAuthorizeUrl(
  redirectUri: string,
  scope: "snsapi_login" | "snsapi_userinfo" = "snsapi_login",
): string {
  // snsapi_login → 开放平台扫码登录；snsapi_userinfo → 公众号内静默/弹窗授权
  const baseUrl =
    scope === "snsapi_login" ? WECHAT_OPEN_AUTH_URL : WECHAT_MP_AUTH_URL;

  const params = new URLSearchParams({
    appid: env.wechatAppId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope,
    state: btoa(redirectUri),
  });

  return `${baseUrl}?${params.toString()}#wechat_redirect`;
}

/** 创建微信 OAuth 回调处理器 */
export function createWechatCallbackHandler() {
  return async (c: Context) => {
    const code = c.req.query("code");
    const state = c.req.query("state");
    const error = c.req.query("error");

    if (error) {
      console.warn("[wechat] OAuth denied:", error);
      return c.redirect("/", 302);
    }

    if (!code || !state) {
      return c.json({ error: "code and state are required" }, 400);
    }

    try {
      const tokenResp = await exchangeCode(code);
      const userInfo = await getUserInfo(
        tokenResp.access_token,
        tokenResp.openid,
      );

      await upsertWechatUser({
        wechatOpenId: userInfo.openid,
        wechatUnionId: userInfo.unionid,
        name: userInfo.nickname,
        avatar: userInfo.headimgurl,
      });

      const sessionToken = await signSessionToken({
        openId: userInfo.openid,
        unionId: userInfo.unionid,
      });

      const cookieOpts = getSessionCookieOptions(c.req.raw.headers);
      setCookie(c, Session.cookieName, sessionToken, {
        ...cookieOpts,
        maxAge: Session.maxAgeMs / 1000,
      });

      return c.redirect("/", 302);
    } catch (err) {
      console.error("[wechat] Callback failed:", err);
      return c.json({ error: "WeChat OAuth callback failed" }, 500);
    }
  };
}
