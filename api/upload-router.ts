import { z } from "zod";
import { createRouter, publicQuery, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { imageUploads, extractedItems } from "@db/schema";
import { eq, and, desc } from "drizzle-orm";
import { extractItemInfoFromImages } from "./services/ai-extraction";
import { mkdir, writeFile, readFile } from "fs/promises";
import path from "path";
import { v4 as uuidv4 } from "uuid";

// 上传文件存储目录
const UPLOAD_DIR = path.resolve(process.cwd(), "uploads");

// 确保上传目录存在
async function ensureUploadDir() {
  try {
    await mkdir(UPLOAD_DIR, { recursive: true });
  } catch {
    // 目录已存在
  }
}

/**
 * 保存Base64图片到本地
 */
async function saveBase64Image(base64Data: string, originalName?: string): Promise<{ filePath: string; fileName: string }> {
  await ensureUploadDir();

  // 从base64提取实际数据
  const base64Pattern = /^data:image\/(png|jpeg|jpg|webp|gif);base64,/;
  const match = base64Data.match(base64Pattern);

  let buffer: Buffer;
  let ext = "png";

  if (match) {
    ext = match[1];
    buffer = Buffer.from(base64Data.replace(base64Pattern, ""), "base64");
  } else {
    // 纯base64字符串
    buffer = Buffer.from(base64Data, "base64");
  }

  const fileName = `${uuidv4()}.${ext}`;
  const filePath = path.join(UPLOAD_DIR, fileName);

  await writeFile(filePath, buffer);

  return { filePath, fileName };
}

/**
 * 读取图片文件为base64
 */
async function readImageAsBase64(filePath: string): Promise<string> {
  const buffer = await readFile(filePath);
  const ext = path.extname(filePath).slice(1) || "png";
  return `data:image/${ext};base64,${buffer.toString("base64")}`;
}

export const uploadRouter = createRouter({
  /**
   * 上传图片并提取信息
   */
  uploadAndExtract: publicQuery
    .input(
      z.object({
        images: z.array(z.string()).min(1).max(5), // Base64编码的图片数组
        originalNames: z.array(z.string()).optional(), // 原始文件名
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = getDb();
      const userId = ctx.user?.id || 1; // 未登录用户使用默认ID

      try {
        // 1. 保存图片到本地
        const savedImages = await Promise.all(
          input.images.map((img, index) =>
            saveBase64Image(img, input.originalNames?.[index])
          )
        );

        // 2. 读取图片为base64，准备调用AI
        const imageBase64List = await Promise.all(
          savedImages.map((img) => readImageAsBase64(img.filePath))
        );

        // 3. 调用AI提取信息
        const extractionResult = await extractItemInfoFromImages(imageBase64List);

        // 4. 尝试保存到数据库（数据库不可用时不影响返回结果）
        let uploadId = 0;
        try {
          const uploadRecords = await Promise.all(
            savedImages.map((img, index) =>
              db.insert(imageUploads).values({
                userId,
                imageUrl: `/uploads/${img.fileName}`,
                originalName: input.originalNames?.[index] || `image_${index}`,
                status: "processing",
              })
            )
          );
          uploadId = Number(uploadRecords[0].insertId) || 0;

          // 保存提取的items
          for (const item of extractionResult.items) {
            await db.insert(extractedItems).values({
              uploadId,
              userId,
              itemName: item.itemName,
              specification: item.specification,
              material: item.material,
              length: item.length ? String(item.length) : null,
              width: item.width ? String(item.width) : null,
              height: item.height ? String(item.height) : null,
              crossSection: item.crossSection,
              crossSectionParams: item.crossSectionParams,
              tolerance: item.tolerance,
              quantity: item.quantity,
              unit: item.unit,
              surfaceTreatment: item.surfaceTreatment,
              remarks: item.remarks,
              rawExtraction: extractionResult.rawResponse as any,
              isEdited: "0",
            });
          }

          // 更新上传记录状态
          if (uploadId > 0) {
            await db
              .update(imageUploads)
              .set({ status: "completed" })
              .where(eq(imageUploads.id, uploadId));
          }
        } catch (dbError) {
          // 数据库不可用，跳过保存，继续返回AI提取结果
          console.warn("[DB Warning] 数据库写入失败，跳过持久化:", (dbError as Error).message);
        }

        return {
          success: true,
          uploadId: uploadId || 1,
          items: extractionResult.items,
          imageUrls: savedImages.map((img) => `/uploads/${img.fileName}`),
          message: `成功提取 ${extractionResult.items.length} 个物品信息`,
        };
      } catch (error) {
        console.error("Upload and extract error:", error);
        throw new Error(
          `处理失败: ${error instanceof Error ? error.message : "未知错误"}`
        );
      }
    }),

  /**
   * 仅上传图片（不提取）
   */
  uploadOnly: publicQuery
    .input(
      z.object({
        images: z.array(z.string()).min(1).max(5),
        originalNames: z.array(z.string()).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = getDb();
      const userId = ctx.user?.id || 1;

      const savedImages = await Promise.all(
        input.images.map((img, index) =>
          saveBase64Image(img, input.originalNames?.[index])
        )
      );

      const uploadRecords = await Promise.all(
        savedImages.map((img, index) =>
          db.insert(imageUploads).values({
            userId,
            imageUrl: `/uploads/${img.fileName}`,
            originalName: input.originalNames?.[index] || `image_${index}`,
            status: "pending",
          })
        )
      );

      return {
        success: true,
        uploadIds: uploadRecords.map((r) => Number(r.insertId)),
        imageUrls: savedImages.map((img) => `/uploads/${img.fileName}`),
      };
    }),

  /**
   * 对已有图片进行AI提取
   */
  extractFromUpload: publicQuery
    .input(z.object({ uploadId: z.number() }))
    .mutation(async ({ input, ctx }) => {
      const db = getDb();
      const userId = ctx.user?.id || 1;

      // 获取上传记录
      const upload = await db
        .select()
        .from(imageUploads)
        .where(
          and(
            eq(imageUploads.id, input.uploadId),
            eq(imageUploads.userId, userId)
          )
        )
        .limit(1);

      if (!upload.length) {
        throw new Error("上传记录不存在");
      }

      // 更新状态为处理中
      await db
        .update(imageUploads)
        .set({ status: "processing" })
        .where(eq(imageUploads.id, input.uploadId));

      try {
        // 读取图片
        const filePath = path.join(
          UPLOAD_DIR,
          path.basename(upload[0].imageUrl)
        );
        const base64Image = await readImageAsBase64(filePath);

        // 调用AI提取
        const result = await extractItemInfoFromImages([base64Image]);

        // 保存提取结果
        await Promise.all(
          result.items.map((item) =>
            db.insert(extractedItems).values({
              uploadId: input.uploadId,
              userId,
              itemName: item.itemName,
              specification: item.specification,
              material: item.material,
              length: item.length ? String(item.length) : null,
              width: item.width ? String(item.width) : null,
              height: item.height ? String(item.height) : null,
              crossSection: item.crossSection,
              crossSectionParams: item.crossSectionParams,
              tolerance: item.tolerance,
              quantity: item.quantity,
              unit: item.unit,
              surfaceTreatment: item.surfaceTreatment,
              remarks: item.remarks,
              rawExtraction: result.rawResponse as any,
              isEdited: "0",
            })
          )
        );

        // 更新状态
        await db
          .update(imageUploads)
          .set({ status: "completed" })
          .where(eq(imageUploads.id, input.uploadId));

        return {
          success: true,
          items: result.items,
        };
      } catch (error) {
        await db
          .update(imageUploads)
          .set({
            status: "failed",
            errorMessage:
              error instanceof Error ? error.message : "提取失败",
          })
          .where(eq(imageUploads.id, input.uploadId));

        throw error;
      }
    }),

  /**
   * 获取用户的提取历史
   */
  list: publicQuery
    .input(
      z
        .object({
          page: z.number().default(1),
          pageSize: z.number().default(10),
        })
        .optional()
    )
    .query(async ({ input, ctx }) => {
      const db = getDb();
      const userId = ctx.user?.id || 1;
      const page = input?.page || 1;
      const pageSize = input?.pageSize || 10;

      try {
        const items = await db
          .select()
          .from(extractedItems)
          .where(eq(extractedItems.userId, userId))
          .orderBy(desc(extractedItems.createdAt))
          .limit(pageSize)
          .offset((page - 1) * pageSize);

        return { items };
      } catch {
        return { items: [] };
      }
    }),

  /**
   * 更新提取的物品信息（用户手动编辑）
   */
  updateItem: publicQuery
    .input(
      z.object({
        id: z.number(),
        itemName: z.string().optional(),
        specification: z.string().optional(),
        material: z.string().optional(),
        length: z.string().nullable().optional(),
        width: z.string().nullable().optional(),
        height: z.string().nullable().optional(),
        crossSection: z.string().optional(),
        crossSectionParams: z.any().optional(),
        tolerance: z.string().optional(),
        quantity: z.number().nullable().optional(),
        unit: z.string().optional(),
        surfaceTreatment: z.string().optional(),
        remarks: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const { id, ...data } = input;

      try {
        await db
          .update(extractedItems)
          .set({
            ...data,
            isEdited: "1",
            updatedAt: new Date(),
          })
          .where(eq(extractedItems.id, id));
      } catch (err) {
        console.warn("[DB Warning] 更新失败:", (err as Error).message);
      }

      return { success: true };
    }),

  /**
   * 删除提取的物品
   */
  deleteItem: publicQuery
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      const db = getDb();
      try {
        await db.delete(extractedItems).where(eq(extractedItems.id, input.id));
      } catch (err) {
        console.warn("[DB Warning] 删除失败:", (err as Error).message);
      }
      return { success: true };
    }),
});
