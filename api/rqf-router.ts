import { z } from "zod";
import { createRouter, publicQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { rqfDocuments, extractedItems } from "@db/schema";
import { eq, and, desc } from "drizzle-orm";
import { generateRQFDocument } from "./services/ai-extraction";
import type { ExtractedItemInfo } from "./services/ai-extraction";
import { smartCropImage } from "./services/image-crop";

/**
 * 生成RQF编号
 */
function generateRQFCode(): string {
  const date = new Date();
  const dateStr = date.toISOString().slice(0, 10).replace(/-/g, "");
  const random = Math.floor(Math.random() * 10000)
    .toString()
    .padStart(4, "0");
  return `RQF-${dateStr}-${random}`;
}

export const rqfRouter = createRouter({
  /**
   * 创建RQF文档
   */
  create: publicQuery
    .input(
      z.object({
        title: z.string().min(1, "标题不能为空"),
        companyName: z.string().optional(),
        contactPerson: z.string().optional(),
        contactPhone: z.string().optional(),
        projectDescription: z.string().optional(),
        deliveryDate: z.string().optional(),
        paymentTerms: z.string().optional(),
        quoteDeadline: z.string().optional(),
        itemIds: z.array(z.number()).default([]),
        // 图片URL列表（嵌入RQF文档）
        imageUrls: z.array(z.string()).optional(),
        // 演示模式：直接传入物品数据
        items: z.array(z.object({
          itemName: z.string(),
          specification: z.string().optional(),
          material: z.string().optional(),
          length: z.number().nullable().optional(),
          width: z.number().nullable().optional(),
          height: z.number().nullable().optional(),
          crossSection: z.string().optional(),
          crossSectionParams: z.any().optional(),
          tolerance: z.string().optional(),
          quantity: z.number().nullable().optional(),
          unit: z.string().default("件"),
          surfaceTreatment: z.string().optional(),
          remarks: z.string().optional(),
        })).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = getDb();
      const userId = ctx.user?.id || 1;

      let extractedItemInfos: ExtractedItemInfo[];

      // 如果传入了items（演示模式），直接使用
      if (input.items && input.items.length > 0) {
        extractedItemInfos = input.items.map((item) => ({
          itemName: item.itemName || "未命名",
          specification: item.specification || "",
          material: item.material || "",
          length: item.length ?? null,
          width: item.width ?? null,
          height: item.height ?? null,
          crossSection: item.crossSection || "",
          crossSectionParams: item.crossSectionParams || null,
          tolerance: item.tolerance || "",
          quantity: item.quantity !== undefined ? item.quantity : null,
          unit: item.unit || "件",
          surfaceTreatment: item.surfaceTreatment || "",
          remarks: item.remarks || "",
          confidence: 1,
        }));
      } else if (input.itemIds.length > 0) {
        // 从数据库获取物品
        const dbItems = await db
          .select()
          .from(extractedItems)
          .where(
            and(
              eq(extractedItems.userId, userId),
              ...input.itemIds.map((id) => eq(extractedItems.id, id))
            )
          );
        if (!dbItems.length) {
          throw new Error("未找到选中的物品");
        }
        extractedItemInfos = dbItems.map((item) => ({
          itemName: item.itemName || "未命名",
          specification: item.specification || "",
          material: item.material || "",
          length: item.length ? parseFloat(item.length) : null,
          width: item.width ? parseFloat(item.width) : null,
          height: item.height ? parseFloat(item.height) : null,
          crossSection: item.crossSection || "",
          crossSectionParams: item.crossSectionParams as any,
          tolerance: item.tolerance || "",
          quantity: item.quantity !== null && item.quantity !== undefined ? item.quantity : null,
          unit: item.unit || "件",
          surfaceTreatment: item.surfaceTreatment || "",
          remarks: item.remarks || "",
          confidence: 1,
        }));
      } else {
        throw new Error("请选择物品或传入物品数据");
      }

      // 生成RQF编号
      const rqfCode = generateRQFCode();
      let rqfId = 0;

      // 尝试创建RQF记录（数据库不可用时不影响返回）
      try {
        const result = await db.insert(rqfDocuments).values({
          userId,
          rqfCode,
          title: input.title,
          companyName: input.companyName,
          contactPerson: input.contactPerson,
          contactPhone: input.contactPhone,
          projectDescription: input.projectDescription,
          deliveryDate: input.deliveryDate,
          paymentTerms: input.paymentTerms,
          quoteDeadline: input.quoteDeadline,
          status: "draft",
          totalItems: extractedItemInfos.length,
        });
        rqfId = Number(result.insertId);

        // 更新物品的RQF关联（仅当itemIds非空时）
        if (input.itemIds.length > 0) {
          await Promise.all(
            input.itemIds.map((id) =>
              db
                .update(extractedItems)
                .set({ rqfId })
                .where(eq(extractedItems.id, id))
            )
          );
        }
      } catch (dbError) {
        console.warn("[DB Warning] RQF数据库写入失败，跳过持久化:", (dbError as Error).message);
      }

      // 智能裁剪图片：只保留产品核心区域
      console.log(`[RQF] imageUrls:`, input.imageUrls);
      let croppedImageUrls: string[] = [];
      if (input.imageUrls && input.imageUrls.length > 0) {
        for (const url of input.imageUrls) {
          console.log(`[RQF] 正在裁剪: ${url}`);
          const cropped = await smartCropImage(url);
          if (cropped && cropped.startsWith('data:image')) {
            // 解码并检查尺寸
            const b64data = cropped.split(',')[1];
            const buf = Buffer.from(b64data, 'base64');
            // JPEG尺寸检测：查找FF C0标记
            let w=0, h=0;
            for (let i=0; i<buf.length-10; i++) {
              if (buf[i] === 0xFF && (buf[i+1] === 0xC0 || buf[i+1] === 0xC2)) {
                h = (buf[i+5] << 8) | buf[i+6];
                w = (buf[i+7] << 8) | buf[i+8];
                break;
              }
            }
            console.log(`[RQF] 裁剪结果: ${w}x${h}, base64长度:${cropped.length}`);
          } else {
            console.log(`[RQF] 裁剪结果: ${cropped ? cropped.substring(0,50) : 'null'}`);
          }
          if (cropped) croppedImageUrls.push(cropped);
        }
      }

      // 生成RQF文档内容（HTML），嵌入裁剪后的图片
      const rqfHtml = await generateRQFDocument(
        extractedItemInfos,
        {
          companyName: input.companyName,
          contactPerson: input.contactPerson,
          contactPhone: input.contactPhone,
          projectDescription: input.projectDescription,
          deliveryDate: input.deliveryDate,
          paymentTerms: input.paymentTerms,
          quoteDeadline: input.quoteDeadline,
        },
        croppedImageUrls.length > 0 ? croppedImageUrls : input.imageUrls
      );

      return {
        success: true,
        rqfId: rqfId || 1,
        rqfCode,
        html: rqfHtml,
        itemCount: extractedItemInfos.length,
      };
    }),

  /**
   * 获取RQF列表
   */
  list: publicQuery
    .input(
      z
        .object({
          page: z.number().default(1),
          pageSize: z.number().default(10),
          status: z.enum(["draft", "published", "completed", "cancelled"]).optional(),
        })
        .optional()
    )
    .query(async ({ input, ctx }) => {
      const db = getDb();
      const userId = ctx.user?.id || 1;
      const page = input?.page || 1;
      const pageSize = input?.pageSize || 10;

      try {
        const conditions = [eq(rqfDocuments.userId, userId)];
        if (input?.status) {
          conditions.push(eq(rqfDocuments.status, input.status));
        }

        const docs = await db
          .select()
          .from(rqfDocuments)
          .where(and(...conditions))
          .orderBy(desc(rqfDocuments.createdAt))
          .limit(pageSize)
          .offset((page - 1) * pageSize);

        return { items: docs };
      } catch {
        return { items: [] };
      }
    }),

  /**
   * 获取RQF详情
   */
  getById: publicQuery
    .input(z.object({ id: z.number() }))
    .query(async ({ input, ctx }) => {
      const db = getDb();
      const userId = ctx.user?.id || 1;

      const docs = await db
        .select()
        .from(rqfDocuments)
        .where(
          and(eq(rqfDocuments.id, input.id), eq(rqfDocuments.userId, userId))
        )
        .limit(1);

      if (!docs.length) {
        throw new Error("RQF文档不存在");
      }

      // 获取关联的物品
      const items = await db
        .select()
        .from(extractedItems)
        .where(eq(extractedItems.rqfId, input.id));

      return { ...docs[0], items };
    }),

  /**
   * 更新RQF状态
   */
  updateStatus: publicQuery
    .input(
      z.object({
        id: z.number(),
        status: z.enum(["draft", "published", "completed", "cancelled"]),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = getDb();
      const userId = ctx.user?.id || 1;

      await db
        .update(rqfDocuments)
        .set({ status: input.status, updatedAt: new Date() })
        .where(
          and(eq(rqfDocuments.id, input.id), eq(rqfDocuments.userId, userId))
        );

      return { success: true };
    }),

  /**
   * 更新RQF信息
   */
  update: publicQuery
    .input(
      z.object({
        id: z.number(),
        title: z.string().optional(),
        companyName: z.string().optional(),
        contactPerson: z.string().optional(),
        contactPhone: z.string().optional(),
        projectDescription: z.string().optional(),
        deliveryDate: z.string().optional(),
        paymentTerms: z.string().optional(),
        quoteDeadline: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = getDb();
      const userId = ctx.user?.id || 1;
      const { id, ...data } = input;

      await db
        .update(rqfDocuments)
        .set({ ...data, updatedAt: new Date() })
        .where(
          and(eq(rqfDocuments.id, id), eq(rqfDocuments.userId, userId))
        );

      return { success: true };
    }),

  /**
   * 删除RQF
   */
  delete: publicQuery
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const db = getDb();
      const userId = ctx.user?.id || 1;

      // 解除物品关联
      await db
        .update(extractedItems)
        .set({ rqfId: null })
        .where(eq(extractedItems.rqfId, input.id));

      // 删除RQF
      await db
        .delete(rqfDocuments)
        .where(
          and(eq(rqfDocuments.id, input.id), eq(rqfDocuments.userId, userId))
        );

      return { success: true };
    }),

  /**
   * 导出RQF为Excel格式数据
   */
  exportExcel: publicQuery
    .input(z.object({ id: z.number() }))
    .query(async ({ input, ctx }) => {
      const db = getDb();
      const userId = ctx.user?.id || 1;

      const docs = await db
        .select()
        .from(rqfDocuments)
        .where(
          and(eq(rqfDocuments.id, input.id), eq(rqfDocuments.userId, userId))
        )
        .limit(1);

      if (!docs.length) {
        throw new Error("RQF文档不存在");
      }

      const items = await db
        .select()
        .from(extractedItems)
        .where(eq(extractedItems.rqfId, input.id));

      // 导出为表格数据格式
      const doc = docs[0];
      return {
        rqfInfo: {
          rqfCode: doc.rqfCode,
          title: doc.title,
          companyName: doc.companyName,
          contactPerson: doc.contactPerson,
          contactPhone: doc.contactPhone,
          projectDescription: doc.projectDescription,
          deliveryDate: doc.deliveryDate,
          paymentTerms: doc.paymentTerms,
          quoteDeadline: doc.quoteDeadline,
          createdAt: doc.createdAt,
          status: doc.status,
        },
        items: items.map((item) => ({
          序号: item.id,
          物品名称: item.itemName,
          规格型号: item.specification,
          材质: item.material,
          长度: item.length,
          宽度: item.width,
          高度: item.height,
          截面形状: item.crossSection,
          截面参数: item.crossSectionParams
            ? JSON.stringify(item.crossSectionParams)
            : "",
          公差: item.tolerance,
          数量: item.quantity,
          单位: item.unit,
          表面处理: item.surfaceTreatment,
          备注: item.remarks,
        })),
      };
    }),
});
