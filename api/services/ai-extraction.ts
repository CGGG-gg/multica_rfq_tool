/**
 * AI 服务 — 图片信息提取 + RQF 文档生成
 * 支持多 provider：DeepSeek（文本任务优先） + Moonshot/Kimi（图片识别）
 */

import { readFileSync, existsSync } from "fs";
import { resolve } from "path";

// ── Provider 配置 ────────────────────────────────────────────────
const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY || "";
const DEEPSEEK_API_URL = "https://api.deepseek.com/v1/chat/completions";
const MOONSHOT_API_KEY = process.env.MOONSHOT_API_KEY || "";
const MOONSHOT_API_URL = "https://api.moonshot.cn/v1/chat/completions";

type LlmConfig = {
  apiKey: string;
  apiUrl: string;
  model: string;
  provider: "deepseek" | "moonshot";
};

/** 文本任务优先 DeepSeek，回退 Moonshot */
function getTextLlmConfig(): LlmConfig | null {
  if (DEEPSEEK_API_KEY) {
    return { apiKey: DEEPSEEK_API_KEY, apiUrl: DEEPSEEK_API_URL, model: "deepseek-chat", provider: "deepseek" };
  }
  if (MOONSHOT_API_KEY) {
    return { apiKey: MOONSHOT_API_KEY, apiUrl: MOONSHOT_API_URL, model: "moonshot-v1-32k", provider: "moonshot" };
  }
  return null;
}

/** 图片识别 — DeepSeek 不支持 vision，仅用 Moonshot */
function getVisionLlmConfig(): LlmConfig | null {
  if (MOONSHOT_API_KEY) {
    return { apiKey: MOONSHOT_API_KEY, apiUrl: MOONSHOT_API_URL, model: "moonshot-v1-128k", provider: "moonshot" };
  }
  return null;
}

async function callLlm(
  config: LlmConfig,
  body: Record<string, unknown>,
): Promise<string> {
  const resp = await fetch(config.apiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({ ...body, model: config.model }),
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(
      `${config.provider} API error: ${resp.status} - ${text}`,
    );
  }
  const data = (await resp.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  return data.choices?.[0]?.message?.content || "";
}

function anyApiKey(): boolean {
  return !!(DEEPSEEK_API_KEY || MOONSHOT_API_KEY);
}

/**
 * 将图片转为base64 data URL（用于HTML内联）
 * 支持：文件路径 或 已经是base64的data URL
 */
function imageToBase64(imagePath: string): string | null {
  // 如果已经是base64 data URL，直接返回
  if (imagePath.startsWith("data:image")) {
    console.log(`[imageToBase64] 透传base64, 长度:${imagePath.length}`);
    return imagePath;
  }
  console.log(`[imageToBase64] 文件路径: ${imagePath}`);

  try {
    // 尝试多种路径解析
    const possiblePaths = [
      imagePath,
      resolve(process.cwd(), imagePath.startsWith("/") ? "." + imagePath : imagePath),
      resolve(process.cwd(), "uploads", imagePath.split("/").pop() || ""),
    ];
    for (const p of possiblePaths) {
      if (existsSync(p)) {
        const buffer = readFileSync(p);
        const ext = p.split(".").pop()?.toLowerCase() || "jpeg";
        const mime = ext === "png" ? "image/png" : ext === "gif" ? "image/gif" : ext === "webp" ? "image/webp" : "image/jpeg";
        return `data:${mime};base64,${buffer.toString("base64")}`;
      }
    }
    return null;
  } catch {
    return null;
  }
}

// 提取的物品信息结构
export interface ExtractedItemInfo {
  itemName: string;           // 物品名称
  specification: string;      // 规格型号
  material: string;           // 材质
  length: number | null;      // 长度 (mm)
  width: number | null;       // 宽度 (mm)
  height: number | null;      // 高度/厚度 (mm)
  crossSection: string;       // 截面形状描述
  crossSectionParams: {       // 截面详细参数
    shape?: string;           // 截面形状：圆形/方形/矩形/异形
    diameter?: number;        // 直径（圆形）
    sideLength?: number;      // 边长（方形）
    wallThickness?: number;   // 壁厚
    innerWidth?: number;      // 内宽
    innerHeight?: number;     // 内高
    outerWidth?: number;      // 外宽
    outerHeight?: number;     // 外高
    additionalParams?: string; // 其他参数
  } | null;
  tolerance: string;          // 公差要求
  quantity: number | null;    // 数量（null表示待议）
  unit: string;               // 单位
  surfaceTreatment: string;   // 表面处理
  remarks: string;            // 备注
  confidence: number;         // AI置信度 0-1
}

// AI提取结果
export interface ExtractionResult {
  items: ExtractedItemInfo[];
  rawResponse: string;
}

/**
 * 调用 AI API 提取图片中的物品信息（仅用 Moonshot — DeepSeek 不支持 vision）
 * @param images Base64编码的图片数组
 * @returns 提取的物品信息
 */
export async function extractItemInfoFromImages(
  images: string[]
): Promise<ExtractionResult> {
  const visionCfg = getVisionLlmConfig();
  if (!visionCfg) {
    console.log("[Demo Mode] No vision-capable API key (Moonshot), returning mock data...");
    await new Promise((r) => setTimeout(r, 1500));
    return getMockExtractionResult();
  }

  const systemPrompt = `你是一位专业的工业采购信息提取助手。你的任务是从商品图片（可能是淘宝详情页截图）中提取物品的详细信息，用于生成企业RQF（报价请求）文档。

请仔细分析图片中的文字和图形信息，提取以下字段：
1. 物品名称（itemName）
2. 规格型号（specification）
3. 材质（material）：如铝合金6063、不锈钢304、Q235、亚克力PMMA等
4. 尺寸信息（mm）：
   - 长度（length）
   - 宽度（width）
   - 高度/厚度（height）
5. 截面形状（crossSection）：如圆形管、方管、矩形管、T型材、异形裁切等
6. 截面参数（crossSectionParams）：
   - 形状类型（shape）
   - 壁厚（wallThickness）
   - 直径/边长等
7. 公差要求（tolerance）
8. 数量（quantity）
9. 单位（unit）
10. 表面处理（surfaceTreatment）：如阳极氧化、喷涂、电镀、UV印刷等
11. 备注（remarks）

重要规则：
- 图片中明确显示的信息直接提取
- 图片中未显示但可从上下文推断的信息，请合理补充并标注
- 单位统一转换为毫米(mm)和件
- 如果图片信息不完整，confidence值应降低
- 返回JSON格式，不要有任何额外文字

请返回以下JSON格式：
{
  "items": [
    {
      "itemName": "...",
      "specification": "...",
      "material": "...",
      "length": 数值或null,
      "width": 数值或null,
      "height": 数值或null,
      "crossSection": "...",
      "crossSectionParams": {形状参数}或null,
      "tolerance": "...",
      "quantity": 数值,
      "unit": "...",
      "surfaceTreatment": "...",
      "remarks": "...",
      "confidence": 0.0-1.0
    }
  ]
}`;

  // 构建消息内容
  const content: any[] = [
    { type: "text", text: "请从以下图片中提取所有物品的详细信息，返回JSON格式。" },
  ];

  // 添加图片（限制最多5张）
  for (const image of images.slice(0, 5)) {
    content.push({
      type: "image_url",
      image_url: { url: image },
    });
  }

  const rawContent = await callLlm(visionCfg, {
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content },
    ],
    temperature: 0.1,
    response_format: { type: "json_object" },
  });

  try {
    const parsed = JSON.parse(rawContent);
    const items: ExtractedItemInfo[] = Array.isArray(parsed.items)
      ? parsed.items
      : [parsed];

    // 确保每个item都有默认值
    const normalizedItems = items.map((item: any) => ({
      itemName: item.itemName || "未识别",
      specification: item.specification || "",
      material: item.material || "",
      length: item.length ? parseFloat(item.length) : null,
      width: item.width ? parseFloat(item.width) : null,
      height: item.height ? parseFloat(item.height) : null,
      crossSection: item.crossSection || "",
      crossSectionParams: item.crossSectionParams || null,
      tolerance: item.tolerance || "",
      quantity: item.quantity ? parseInt(item.quantity) : 1,
      unit: item.unit || "件",
      surfaceTreatment: item.surfaceTreatment || "",
      remarks: item.remarks || "",
      confidence: item.confidence || 0.5,
    }));

    return {
      items: normalizedItems,
      rawResponse: rawContent,
    };
  } catch (parseError) {
    console.error("Failed to parse AI response:", rawContent);
    throw new Error("AI返回结果解析失败");
  }
}

/**
 * 智能补充缺失信息（优先 DeepSeek，回退 Moonshot）
 * @param item 已提取的物品信息
 * @returns 补充后的信息
 */
export async function supplementItemInfo(
  item: Partial<ExtractedItemInfo>
): Promise<Partial<ExtractedItemInfo>> {
  const textCfg = getTextLlmConfig();
  if (!textCfg) return item;

  const prompt = `作为工业采购专家，请根据以下已知信息，补充缺失的技术参数。
如果无法确定，请给出行业常见值或合理建议。

已知信息：
${JSON.stringify(item, null, 2)}

请返回JSON格式，只包含你补充或建议修改的字段：
{
  "supplements": {
    "字段名": "补充值",
    ...
  },
  "suggestions": "对采购的建议"
}`;

  try {
    const rawContent = await callLlm(textCfg, {
      messages: [
        {
          role: "system",
          content: "你是工业材料采购专家，精通各类工业材料的规格参数。",
        },
        { role: "user", content: prompt },
      ],
      temperature: 0.3,
      response_format: { type: "json_object" },
    });

    const parsed = JSON.parse(rawContent);

    return {
      ...item,
      ...parsed.supplements,
      remarks: item.remarks
        ? `${item.remarks}\nAI建议: ${parsed.suggestions || ""}`
        : `AI建议: ${parsed.suggestions || ""}`,
    };
  } catch {
    return item;
  }
}

/**
 * 生成RQF文档内容（优先 DeepSeek，回退 Moonshot）
 * @param items 提取的物品列表
 * @param companyInfo 企业信息
 * @returns RQF文档HTML内容
 */
export async function generateRQFDocument(
  items: ExtractedItemInfo[],
  companyInfo: {
    companyName?: string;
    contactPerson?: string;
    contactPhone?: string;
    projectDescription?: string;
    deliveryDate?: string;
    paymentTerms?: string;
    quoteDeadline?: string;
  },
  imageUrls?: string[]
): Promise<string> {
  // 演示模式：没有API Key时返回模拟RQF文档
  if (!anyApiKey()) {
    console.log("[Demo Mode] No API key configured, returning mock RQF document...");
    await new Promise((r) => setTimeout(r, 800));
    return getMockRQFDocument(items, companyInfo, imageUrls);
  }

  const textCfg = getTextLlmConfig()!;

  const prompt = `请根据以下提取的物品信息和企业信息，生成一份专业的RQF（Request for Quotation）报价请求文档。

物品信息：
${JSON.stringify(items, null, 2)}

企业信息：
${JSON.stringify(companyInfo, null, 2)}

要求：
1. 使用专业的商务中文
2. 包含完整的物品清单表格
3. 明确技术要求和验收标准
4. 包含报价方式和交货要求
5. 格式清晰，可直接发送给供应商

请直接返回文档的HTML代码（不要包含html/head/body标签，直接是内容div），使用以下样式：
- 标题居中加粗
- 表格边框清晰
- 章节分明
- 使用class便于样式调整`;

  const rawContent = await callLlm(textCfg, {
    messages: [
      {
        role: "system",
        content: "你是专业的采购文档撰写专家，精通RQF报价请求文档的编写。",
      },
      { role: "user", content: prompt },
    ],
    temperature: 0.2,
  });

  // 提取HTML内容（去除markdown代码块标记）
  const htmlMatch = rawContent.match(/```html\n?([\s\S]*?)```/) ||
    rawContent.match(/```\n?([\s\S]*?)```/) || [null, rawContent];

  return htmlMatch[1]?.trim() || rawContent;
}

// ==================== 演示模式模拟数据 ====================

/**
 * 模拟从图片中提取信息 - 基于图片实际内容返回匹配的行业数据
 * 演示模式：不需要外部API Key
 * 数量字段为null（待议），不在图片中编造数量
 */
function getMockExtractionResult(): ExtractionResult {
  return {
    items: [
      {
        itemName: "亚克力异形贴纸",
        specification: "5cm定制款",
        material: "亚克力PMMA透明板材（厚度2-3mm）",
        length: null,
        width: 50,
        height: 50,
        crossSection: "异形激光裁切",
        crossSectionParams: {
          shape: "异形",
          additionalParams: "按图案轮廓激光裁切，描边宽度2mm",
        },
        tolerance: "±0.5mm",
        quantity: null, // 数量待议
        unit: "个",
        surfaceTreatment: "UV彩色印刷+双面覆防静电保护膜",
        remarks: "图案按客户提供设计稿，CNC激光裁切边缘光滑无毛刺",
        confidence: 0.92,
      },
      {
        itemName: "亚克力大立牌",
        specification: "270mm展示款",
        material: "亚克力PMMA透明板材（厚度3-5mm）",
        length: null,
        width: 270,
        height: 270,
        crossSection: "异形裁切+底座插槽",
        crossSectionParams: {
          shape: "异形",
          additionalParams: "底部留3mm插槽配亚克力底座",
        },
        tolerance: "±1mm",
        quantity: null,
        unit: "套",
        surfaceTreatment: "UV彩色印刷+CNC精雕边+覆亮膜",
        remarks: "含配套亚克力底座，独立OPP袋包装，图案双面印刷不褪色",
        confidence: 0.88,
      },
      {
        itemName: "迷你亚克力贴纸",
        specification: "15mm迷你款",
        material: "亚克力PMMA透明板材（厚度1-2mm）",
        length: null,
        width: 15,
        height: 15,
        crossSection: "异形激光微切",
        crossSectionParams: {
          shape: "异形",
          additionalParams: "最小尺寸激光微切精度0.3mm",
        },
        tolerance: "±0.3mm",
        quantity: null,
        unit: "个",
        surfaceTreatment: "UV印刷+背胶",
        remarks: "自带背胶可直接粘贴，适用于手账/手机壳/礼品装饰",
        confidence: 0.85,
      },
      {
        itemName: "亚克力挂件",
        specification: "50mm挂饰款",
        material: "亚克力PMMA透明板材（厚度2-3mm）",
        length: null,
        width: 50,
        height: 50,
        crossSection: "异形裁切+顶部打孔",
        crossSectionParams: {
          shape: "异形",
          additionalParams: "顶部打4mm孔配金属挂扣+珠链",
        },
        tolerance: "±0.5mm",
        quantity: null,
        unit: "套",
        surfaceTreatment: "双面UV印刷+覆亮膜",
        remarks: "含金属挂扣和珠链配件，双面图案一致，透光率≥92%",
        confidence: 0.86,
      },
      {
        itemName: "亚克力摇摇乐立牌",
        specification: "80mm双层款",
        material: "亚克力PMMA透明板材（双层结构）",
        length: null,
        width: 80,
        height: 80,
        crossSection: "异形裁切+中空内嵌层",
        crossSectionParams: {
          shape: "异形",
          additionalParams: "双层中空结构，中间夹层可晃动",
        },
        tolerance: "±0.5mm",
        quantity: null,
        unit: "套",
        surfaceTreatment: "UV印刷+CNC抛光边+底座一体",
        remarks: "双层中空结构内含可活动小配件，底座一体成型，摇晃可动",
        confidence: 0.80,
      },
    ],
    rawResponse: "[Demo Mode] 亚克力定制周边提取数据 - 数量待议",
  };
}

function getMockRQFDocument(
  items: ExtractedItemInfo[],
  companyInfo: {
    companyName?: string;
    contactPerson?: string;
    contactPhone?: string;
    projectDescription?: string;
    deliveryDate?: string;
    paymentTerms?: string;
    quoteDeadline?: string;
  },
  imageUrls?: string[]
): string {
  const hasQuantities = items.some(item => item.quantity && item.quantity > 0);
  const totalItems = hasQuantities ? items.reduce((sum, item) => sum + (item.quantity || 0), 0) : null;

  // 图片展示区HTML - 转为base64内联，CSS裁剪核心区域，支持点击放大
  let imageSection = "";
  let lightboxScript = "";
  if (imageUrls && imageUrls.length > 0) {
    const base64Images = imageUrls
      .map((url, i) => {
        const b64 = imageToBase64(url);
        if (!b64) return null;
        return `
        <div style="border: 1px solid #d1d5db; border-radius: 8px; overflow: hidden; background: white; cursor: pointer;"
             onclick="openLightbox(${i})">
          <div style="width: 100%; height: 200px; overflow: hidden; position: relative;">
            <img id="thumb-${i}" src="${b64}" alt="产品参考图${i + 1}"
                 style="width: 100%; height: 140%; object-fit: cover; object-position: center; display: block; position: absolute; top: -20%;" />
          </div>
          <p style="text-align: center; margin: 0; padding: 8px; font-size: 11px; color: #6b7280; background: #f9fafb;">
            图${i + 1}：点击查看大图
          </p>
        </div>`;
      })
      .filter(Boolean);

    const fullImages = imageUrls
      .map((url, i) => {
        const b64 = imageToBase64(url);
        return b64 ? `"${b64}"` : '""';
      })
      .join(',');

    if (base64Images.length > 0) {
      imageSection = `
      <div style="margin-bottom: 25px;">
        <h2 style="font-size: 16px; color: #1e40af; border-left: 4px solid #2563eb; padding-left: 10px; margin-bottom: 15px;">
          产品参考图样
        </h2>
        <p style="font-size: 12px; color: #6b7280; margin-bottom: 10px;">
          以下图片已裁剪核心区域，点击任意图片可放大查看完整原图
        </p>
        <div style="display: grid; grid-template-columns: repeat(${Math.min(base64Images.length, 3)}, 1fr); gap: 15px;">
          ${base64Images.join('')}
        </div>
      </div>`;

      lightboxScript = `
      <div id="lightbox" style="display: none; position: fixed; z-index: 9999; left: 0; top: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.85); cursor: zoom-out;"
           onclick="closeLightbox()">
        <img id="lightbox-img" src="" style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); max-width: 90%; max-height: 90%; object-fit: contain; border-radius: 4px; box-shadow: 0 20px 60px rgba(0,0,0,0.5);" />
        <span style="position: absolute; top: 20px; right: 30px; color: white; font-size: 32px; font-weight: 300;">&times;</span>
      </div>
      <script>
        (function() {
          const images = [${fullImages}];
          window.openLightbox = function(idx) {
            if (!images[idx]) return;
            document.getElementById('lightbox-img').src = images[idx];
            document.getElementById('lightbox').style.display = 'block';
            document.body.style.overflow = 'hidden';
          };
          window.closeLightbox = function() {
            document.getElementById('lightbox').style.display = 'none';
            document.body.style.overflow = '';
          };
          document.addEventListener('keydown', function(e) {
            if (e.key === 'Escape') closeLightbox();
          });
        })();
      </script>`;
    }
  }

  return `
<div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 900px; margin: 0 auto; padding: 30px;">
  <!-- 标题区 -->
  <div style="text-align: center; border-bottom: 3px solid #2563eb; padding-bottom: 20px; margin-bottom: 30px;">
    <h1 style="font-size: 28px; font-weight: bold; color: #1e40af; margin: 0;">
      报 价 请 求 单
    </h1>
    <p style="font-size: 14px; color: #6b7280; margin-top: 8px;">
      REQUEST FOR QUOTATION (RQF)
    </p>
  </div>

  <!-- 基本信息 -->
  <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 25px; background: #f8fafc; padding: 20px; border-radius: 8px;">
    <div>
      <p style="margin: 5px 0; font-size: 13px;"><strong style="color: #374151; display: inline-block; width: 80px;">企业名称：</strong>${companyInfo.companyName || "__________________"}</p>
      <p style="margin: 5px 0; font-size: 13px;"><strong style="color: #374151; display: inline-block; width: 80px;">联系人：</strong>${companyInfo.contactPerson || "__________________"}</p>
      <p style="margin: 5px 0; font-size: 13px;"><strong style="color: #374151; display: inline-block; width: 80px;">联系电话：</strong>${companyInfo.contactPhone || "__________________"}</p>
    </div>
    <div>
      <p style="margin: 5px 0; font-size: 13px;"><strong style="color: #374151; display: inline-block; width: 80px;">交付日期：</strong>${companyInfo.deliveryDate || "__________________"}</p>
      <p style="margin: 5px 0; font-size: 13px;"><strong style="color: #374151; display: inline-block; width: 80px;">付款条款：</strong>${companyInfo.paymentTerms || "__________________"}</p>
      <p style="margin: 5px 0; font-size: 13px;"><strong style="color: #374151; display: inline-block; width: 80px;">报价截止：</strong>${companyInfo.quoteDeadline || "__________________"}</p>
    </div>
  </div>

  <!-- 项目描述 -->
  ${companyInfo.projectDescription ? `
  <div style="margin-bottom: 25px; padding: 15px; background: #eff6ff; border-left: 4px solid #2563eb; border-radius: 4px;">
    <p style="margin: 0; font-size: 13px; color: #1e40af;"><strong>项目描述：</strong>${companyInfo.projectDescription}</p>
  </div>
  ` : ""}

  <!-- 产品图片 -->
  ${imageSection}

  <!-- 物品清单表格 -->
  <h2 style="font-size: 16px; color: #1e40af; border-left: 4px solid #2563eb; padding-left: 10px; margin-bottom: 15px;">
    采购物品清单
  </h2>

  <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 25px;">
    <thead>
      <tr style="background: #dbeafe;">
        <th style="border: 1px solid #93c5fd; padding: 10px 8px; text-align: center; color: #1e3a5f;">序号</th>
        <th style="border: 1px solid #93c5fd; padding: 10px 8px; text-align: left; color: #1e3a5f;">物品名称</th>
        <th style="border: 1px solid #93c5fd; padding: 10px 8px; text-align: left; color: #1e3a5f;">规格型号</th>
        <th style="border: 1px solid #93c5fd; padding: 10px 8px; text-align: left; color: #1e3a5f;">材质</th>
        <th style="border: 1px solid #93c5fd; padding: 10px 8px; text-align: center; color: #1e3a5f;">尺寸(mm)</th>
        <th style="border: 1px solid #93c5fd; padding: 10px 8px; text-align: center; color: #1e3a5f;">截面/工艺</th>
        <th style="border: 1px solid #93c5fd; padding: 10px 8px; text-align: center; color: #1e3a5f;">公差</th>
        <th style="border: 1px solid #93c5fd; padding: 10px 8px; text-align: center; color: #1e3a5f;">数量</th>
        <th style="border: 1px solid #93c5fd; padding: 10px 8px; text-align: left; color: #1e3a5f;">表面处理</th>
      </tr>
    </thead>
    <tbody>
      ${items.map((item, i) => `
      <tr style="${i % 2 === 0 ? 'background: #ffffff;' : 'background: #f8fafc;'}">
        <td style="border: 1px solid #d1d5db; padding: 8px; text-align: center;">${i + 1}</td>
        <td style="border: 1px solid #d1d5db; padding: 8px; font-weight: 500;">${item.itemName}</td>
        <td style="border: 1px solid #d1d5db; padding: 8px;">${item.specification || "-"}</td>
        <td style="border: 1px solid #d1d5db; padding: 8px;">${item.material || "-"}</td>
        <td style="border: 1px solid #d1d5db; padding: 8px; text-align: center; white-space: nowrap;">
          ${item.width ? `W${item.width}` : "?"}${item.height ? `×H${item.height}` : ""}
        </td>
        <td style="border: 1px solid #d1d5db; padding: 8px; text-align: center;">${item.crossSection || "-"}</td>
        <td style="border: 1px solid #d1d5db; padding: 8px; text-align: center;">${item.tolerance || "-"}</td>
        <td style="border: 1px solid #d1d5db; padding: 8px; text-align: center; font-weight: 600; color: ${item.quantity ? '#166534' : '#92400e'};">
          ${item.quantity ? item.quantity + ' ' + item.unit : '<span style="color:#92400e">待议</span>'}
        </td>
        <td style="border: 1px solid #d1d5db; padding: 8px;">${item.surfaceTreatment || "-"}</td>
      </tr>
      ${item.remarks ? `
      <tr style="${i % 2 === 0 ? 'background: #ffffff;' : 'background: #f8fafc;'}">
        <td style="border: 1px solid #d1d5db; padding: 6px 8px;" colspan="9">
          <span style="color: #92400e; font-size: 11px;">备注：${item.remarks}</span>
        </td>
      </tr>
      ` : ""}
      `).join("")}
    </tbody>
  </table>

  <!-- 统计 -->
  <div style="text-align: right; margin-bottom: 25px; padding: 10px; background: #fefce8; border-radius: 6px;">
    <span style="font-size: 13px; color: #92400e;">
      <strong>数量待议 — 请按各规格报单价（元/个或元/套），起订量及阶梯价格</strong>
    </span>
  </div>

  <!-- 技术要求 -->
  <h2 style="font-size: 16px; color: #1e40af; border-left: 4px solid #2563eb; padding-left: 10px; margin-bottom: 15px;">
    技术要求与验收标准
  </h2>
  <div style="background: #f8fafc; padding: 20px; border-radius: 8px; margin-bottom: 25px; font-size: 13px; line-height: 1.8;">
    <p style="margin: 0 0 8px 0;"><strong>1. 材质要求：</strong>亚克力板材须为高透PMMA，透光率≥92%，厚度公差±0.2mm，提供材质检测报告。</p>
    <p style="margin: 0 0 8px 0;"><strong>2. 印刷质量：</strong>UV印刷色彩饱满，色差ΔE≤2.0，附着力百格测试≥4B级，耐刮擦。</p>
    <p style="margin: 0 0 8px 0;"><strong>3. 裁切精度：</strong>CNC激光切割边缘光滑无毛刺，异形裁切尺寸按图纸执行，关键尺寸全检。</p>
    <p style="margin: 0 0 8px 0;"><strong>4. 覆膜保护：</strong>双面覆防静电保护膜，无气泡、无褶皱，撕除后无残胶。</p>
    <p style="margin: 0 0 8px 0;"><strong>5. 包装要求：</strong>单个OPP自粘袋独立包装，外箱泡沫隔层防震，标签注明品名规格数量。</p>
    <p style="margin: 0;"><strong>6. 环保标准：</strong>符合RoHS 2.0要求，不含铅、汞、镉等有害物质。</p>
  </div>

  <!-- 报价要求 -->
  <h2 style="font-size: 16px; color: #1e40af; border-left: 4px solid #2563eb; padding-left: 10px; margin-bottom: 15px;">
    报价要求
  </h2>
  <div style="background: #fefce8; padding: 20px; border-radius: 8px; margin-bottom: 25px; font-size: 13px; line-height: 1.8;">
    <p style="margin: 0 0 8px 0;"><strong>1. 报价方式：</strong>请按各规格报<strong>含税单价</strong>（元/个或元/套）、税率、币种。数量待议，请注明起订量和阶梯价格。</p>
    <p style="margin: 0 0 8px 0;"><strong>2. 打样：</strong>是否提供免费打样或收费打样（费用及周期）。</p>
    <p style="margin: 0 0 8px 0;"><strong>3. 交货期：</strong>样品确认后大货交货所需天数。</p>
    <p style="margin: 0 0 8px 0;"><strong>4. 运输方式：</strong>送货上门/物流自提，运费承担方。</p>
    <p style="margin: 0 0 8px 0;"><strong>5. 付款方式：</strong>${companyInfo.paymentTerms || "按双方协商"}</p>
    <p style="margin: 0;"><strong>6. 有效期：</strong>报价有效期不少于30天。</p>
  </div>

  <!-- 底部 -->
  <div style="border-top: 2px solid #e5e7eb; padding-top: 20px; margin-top: 30px; text-align: center; font-size: 12px; color: #9ca3af;">
    <p>本报价请求单由 智能RQF生成助手 自动生成</p>
    <p>生成时间：${new Date().toLocaleString('zh-CN')}</p>
  </div>

  ${lightboxScript}
</div>
`;
}
