import { eq } from "drizzle-orm";
import * as schema from "@db/schema";
import type { InsertUser } from "@db/schema";
import { getDb } from "./connection";
import { env } from "../lib/env";

export async function findUserByUnionId(unionId: string) {
  const rows = await getDb()
    .select()
    .from(schema.users)
    .where(eq(schema.users.unionId, unionId))
    .limit(1);
  return rows.at(0);
}

export async function upsertUser(data: InsertUser) {
  const values = { ...data, loginType: "kimi" as const };
  const updateSet: Partial<InsertUser> = {
    lastSignInAt: new Date(),
    ...data,
  };

  if (
    values.role === undefined &&
    values.unionId &&
    values.unionId === env.ownerUnionId
  ) {
    values.role = "admin";
    updateSet.role = "admin";
  }

  await getDb()
    .insert(schema.users)
    .values(values)
    .onDuplicateKeyUpdate({ set: updateSet });
}

// ── 微信用户查询 ─────────────────────────────────────────────────

export async function findUserByWechatOpenId(openId: string) {
  const rows = await getDb()
    .select()
    .from(schema.users)
    .where(eq(schema.users.wechatOpenId, openId))
    .limit(1);
  return rows.at(0);
}

export async function upsertWechatUser(data: {
  wechatOpenId: string;
  wechatUnionId?: string;
  name: string;
  avatar: string;
}) {
  const values = {
    wechatOpenId: data.wechatOpenId,
    wechatUnionId: data.wechatUnionId,
    name: data.name,
    avatar: data.avatar,
    loginType: "wechat" as const,
    lastSignInAt: new Date(),
  };

  await getDb()
    .insert(schema.users)
    .values(values)
    .onDuplicateKeyUpdate({
      set: {
        wechatUnionId: data.wechatUnionId,
        name: data.name,
        avatar: data.avatar,
        lastSignInAt: new Date(),
      },
    });
}
