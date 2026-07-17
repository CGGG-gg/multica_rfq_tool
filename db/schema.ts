import {
  mysqlTable,
  mysqlEnum,
  serial,
  varchar,
  text,
  timestamp,
  json,
  int,
  decimal,
  bigint,
} from "drizzle-orm/mysql-core";

// ==========================================
// 用户表（认证系统自带 — Kimi OAuth / 微信登录）
// ==========================================
export const users = mysqlTable("users", {
  id: serial("id").primaryKey(),
  // Kimi OAuth 用户唯一标识（微信登录时可为空）
  unionId: varchar("unionId", { length: 255 }).unique(),
  // 微信 OpenID（Kimi 登录时可为空）
  wechatOpenId: varchar("wechatOpenId", { length: 255 }).unique(),
  // 微信 UnionID（跨应用统一标识，可为空）
  wechatUnionId: varchar("wechatUnionId", { length: 255 }),
  // 登录方式
  loginType: mysqlEnum("loginType", ["kimi", "wechat"]).default("kimi").notNull(),
  name: varchar("name", { length: 255 }),
  email: varchar("email", { length: 320 }),
  avatar: text("avatar"),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
  lastSignInAt: timestamp("lastSignInAt").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

// ==========================================
// 图片上传记录表
// ==========================================
export const imageUploads = mysqlTable("image_uploads", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  // 图片存储路径/URL
  imageUrl: text("imageUrl").notNull(),
  // 原始文件名
  originalName: varchar("originalName", { length: 500 }),
  // 文件大小（字节）
  fileSize: int("fileSize"),
  // MIME类型
  mimeType: varchar("mimeType", { length: 100 }),
  // 处理状态
  status: mysqlEnum("status", ["pending", "processing", "completed", "failed"])
    .default("pending")
    .notNull(),
  // 失败原因
  errorMessage: text("errorMessage"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export type ImageUpload = typeof imageUploads.$inferSelect;
export type InsertImageUpload = typeof imageUploads.$inferInsert;

// ==========================================
// AI提取的物品信息表
// ==========================================
export const extractedItems = mysqlTable("extracted_items", {
  id: serial("id").primaryKey(),
  // 关联的上传图片ID
  uploadId: bigint("uploadId", { mode: "number", unsigned: true }).notNull(),
  // 关联的用户ID
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  // 物品名称
  itemName: varchar("itemName", { length: 500 }),
  // 规格型号
  specification: varchar("specification", { length: 500 }),
  // 材质
  material: varchar("material", { length: 255 }),
  // 长度（mm）
  length: decimal("length", { precision: 15, scale: 2 }),
  // 宽度（mm）
  width: decimal("width", { precision: 15, scale: 2 }),
  // 高度/厚度（mm）
  height: decimal("height", { precision: 15, scale: 2 }),
  // 截面形状描述
  crossSection: varchar("crossSection", { length: 255 }),
  // 截面图参数（JSON存储详细参数）
  crossSectionParams: json("crossSectionParams"),
  // 公差要求
  tolerance: varchar("tolerance", { length: 255 }),
  // 数量（null表示待议）
  quantity: int("quantity"),
  // 单位
  unit: varchar("unit", { length: 50 }).default("件"),
  // 表面处理
  surfaceTreatment: varchar("surfaceTreatment", { length: 255 }),
  // 备注
  remarks: text("remarks"),
  // 原始AI提取的完整JSON（用于调试和回溯）
  rawExtraction: json("rawExtraction"),
  // 编辑状态：用户是否手动修改过
  isEdited: mysqlEnum("isEdited", ["0", "1"]).default("0").notNull(),
  // 关联的RQF文档ID（可为空，未生成RQF前）
  rqfId: bigint("rqfId", { mode: "number", unsigned: true }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export type ExtractedItem = typeof extractedItems.$inferSelect;
export type InsertExtractedItem = typeof extractedItems.$inferInsert;

// ==========================================
// RQF文档表
// ==========================================
export const rqfDocuments = mysqlTable("rqf_documents", {
  id: serial("id").primaryKey(),
  // 关联用户ID
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  // RQF编号（自动生成）
  rqfCode: varchar("rqfCode", { length: 100 }).notNull().unique(),
  // 文档标题
  title: varchar("title", { length: 500 }),
  // 企业名称
  companyName: varchar("companyName", { length: 500 }),
  // 联系人
  contactPerson: varchar("contactPerson", { length: 255 }),
  // 联系电话
  contactPhone: varchar("contactPhone", { length: 50 }),
  // 项目描述
  projectDescription: text("projectDescription"),
  // 交付日期要求
  deliveryDate: varchar("deliveryDate", { length: 255 }),
  // 付款条款
  paymentTerms: varchar("paymentTerms", { length: 500 }),
  // 报价截止日期
  quoteDeadline: varchar("quoteDeadline", { length: 255 }),
  // 状态
  status: mysqlEnum("status", ["draft", "published", "completed", "cancelled"])
    .default("draft")
    .notNull(),
  // 物品总数
  totalItems: int("totalItems").default(0),
  // 导出次数
  exportCount: int("exportCount").default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export type RqfDocument = typeof rqfDocuments.$inferSelect;
export type InsertRqfDocument = typeof rqfDocuments.$inferInsert;
