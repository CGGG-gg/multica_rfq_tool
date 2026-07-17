import type { FetchCreateContextFnOptions } from "@trpc/server/adapters/fetch";
import type { User } from "@db/schema";
import { authenticateRequest } from "./kimi/auth";
import { verifyWechatSessionToken } from "./wechat/auth";
import { findUserByWechatOpenId } from "./queries/users";
import * as cookie from "cookie";
import { Session } from "@contracts/constants";

export type TrpcContext = {
  req: Request;
  resHeaders: Headers;
  user?: User;
};

export async function createContext(
  opts: FetchCreateContextFnOptions,
): Promise<TrpcContext> {
  const ctx: TrpcContext = { req: opts.req, resHeaders: opts.resHeaders };
  const cookies = cookie.parse(opts.req.headers.get("cookie") || "");
  const token = cookies[Session.cookieName];
  if (!token) return ctx;

  // 先尝试 Kimi OAuth session
  try {
    ctx.user = await authenticateRequest(opts.req.headers);
  } catch {
    // Kimi 认证失败，继续尝试微信
  }
  if (ctx.user) return ctx;

  // 再尝试微信 session
  try {
    const wechatClaim = await verifyWechatSessionToken(token);
    if (wechatClaim) {
      ctx.user = await findUserByWechatOpenId(wechatClaim.openId);
    }
  } catch {
    // 微信认证也失败，user 保持 undefined
  }
  return ctx;
}
