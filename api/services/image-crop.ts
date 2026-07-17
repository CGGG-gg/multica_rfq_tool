/**
 * 智能图片区域检测与裁剪
 * 分析图片像素内容，检测产品核心区域，裁掉平台logo/导航/空白等无关信息
 * 
 * 裁剪原理：
 *   1. 将图片纵向分为40个水平条带
 *   2. 计算每个条带的像素颜色方差（方差越大 = 内容越丰富）
 *   3. 从上往下扫描，找到第一个内容密集的条带作为"顶部"
 *   4. 从下往上扫描，找到最后一个内容密集的条带作为"底部"
 *   5. 保留核心区域，裁掉顶部导航栏、底部推荐/页脚等无关区域
 */

import { readFileSync, existsSync, writeFileSync, unlinkSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { execSync } from "child_process";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

function resolveImagePath(imagePath: string): string | null {
  if (imagePath.startsWith("data:image")) return imagePath;
  const fileName = imagePath.split("/").pop() || "";
  const possiblePaths = [
    imagePath,
    resolve(process.cwd(), imagePath.startsWith("/") ? "." + imagePath : imagePath),
    resolve(process.cwd(), "uploads", fileName),
    resolve(__dirname, "..", "..", "uploads", fileName),
    resolve(__dirname, "..", "uploads", fileName),
    "/mnt/agents/output/app/uploads/" + fileName,
  ];
  for (const p of possiblePaths) {
    if (existsSync(p)) return p;
  }
  return null;
}

function bufferToBase64(buffer: Buffer, mime: string): string {
  return "data:" + mime + ";base64," + buffer.toString("base64");
}

/**
 * 智能裁剪产品图片
 * 调用Python PIL进行真正的内容检测和裁剪
 * 返回裁剪后的base64 data URL
 */
export function smartCropImage(imagePath: string): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      const actualPath = resolveImagePath(imagePath);
      console.log("[smartCrop] 输入路径: " + imagePath + ", 解析后: " + actualPath);
      if (!actualPath) {
        console.log("[smartCrop] 未找到文件，返回null");
        resolve(null);
        return;
      }

      // 检查Python是否可用
      try {
        execSync("python3 --version", { stdio: "ignore" });
      } catch {
        console.log("[smartCrop] Python3不可用，返回原始图片");
        const buffer = readFileSync(actualPath);
        const ext = actualPath.split(".").pop()?.toLowerCase() || "jpeg";
        const mime = ext === "png" ? "image/png" : "image/jpeg";
        resolve(bufferToBase64(buffer, mime));
        return;
      }

      // Python脚本：使用字符串拼接（+）避免与JS模板字符串冲突
      // 特别注意：Python代码中不能出现 ${...} 语法，会被JS解析
      const escapedPath = actualPath.replace(/'/g, "'\\''");
      
      const scriptLines = [
        "import sys",
        "from PIL import Image",
        "import io, base64, os",
        "",
        "img_path = '" + escapedPath + "'",
        "img = Image.open(img_path)",
        "w, h = img.size",
        "",
        "# 转换为RGB分析",
        "rgb = img.convert('RGB')",
        "pixels = list(rgb.getdata())",
        "",
        "# 网格分析：将图片分为40行，计算每行的像素方差",
        "grid_rows = 40",
        "cell_h = h // grid_rows",
        "",
        "row_variance = []",
        "for row in range(grid_rows):",
        "    y_start = row * cell_h",
        "    y_end = min((row + 1) * cell_h, h)",
        "    row_pixels = []",
        "    step_y = max(1, (y_end - y_start) // 10)",
        "    step_x = max(1, w // 20)",
        "    for y in range(y_start, y_end, step_y):",
        "        for x in range(0, w, step_x):",
        "            idx = y * w + x",
        "            if idx < len(pixels):",
        "                r, g, b = pixels[idx]",
        "                row_pixels.append(r + g + b)",
        "    if len(row_pixels) > 1:",
        "        mean = sum(row_pixels) / len(row_pixels)",
        "        variance = sum((p - mean) ** 2 for p in row_pixels) / len(row_pixels)",
        "        row_variance.append(variance)",
        "    else:",
        "        row_variance.append(0)",
        "",
        "# 归一化",
        "max_var = max(row_variance) if max(row_variance) else 1",
        "row_variance = [v / max_var for v in row_variance]",
        "",
        "# 自适应阈值检测",
        "mean_var = sum(row_variance) / len(row_variance)",
        "sorted_var = sorted(row_variance)",
        "median_var = sorted_var[len(sorted_var) // 2]",
        "threshold = mean_var * 0.5",
        "",
        "# 找到第一个超过阈值的行（顶部边界）",
        "top_row = 0",
        "for i, v in enumerate(row_variance):",
        "    if v > threshold:",
        "        top_row = max(0, i - 1)",
        "        break",
        "",
        "# 找到最后一个超过阈值的行（底部边界）",
        "bottom_row = grid_rows - 1",
        "for i in range(grid_rows - 1, -1, -1):",
        "    if row_variance[i] > threshold:",
        "        bottom_row = min(grid_rows - 1, i + 1)",
        "        break",
        "",
        "# 确保裁剪区域合理（至少保留50%高度，不超过95%）",
        "content_ratio = (bottom_row - top_row) / grid_rows",
        "if content_ratio < 0.5:",
        "    threshold = mean_var * 0.3",
        "    top_row = 0",
        "    for i, v in enumerate(row_variance):",
        "        if v > threshold:",
        "            top_row = max(0, i - 1)",
        "            break",
        "    bottom_row = grid_rows - 1",
        "    for i in range(grid_rows - 1, -1, -1):",
        "        if row_variance[i] > threshold:",
        "            bottom_row = min(grid_rows - 1, i + 1)",
        "            break",
        "elif content_ratio > 0.95:",
        "    top_row = int(grid_rows * 0.05)",
        "    bottom_row = int(grid_rows * 0.95)",
        "",
        "# 执行裁剪",
        "crop_top = int(top_row / grid_rows * h)",
        "crop_bottom = int(bottom_row / grid_rows * h)",
        "cropped = img.crop((0, crop_top, w, crop_bottom))",
        "",
        "# 调试日志",
        "debug_msg = 'original=' + str(w) + 'x' + str(h) + ' top=' + str(top_row) + ' bottom=' + str(bottom_row) + ' crop_y=' + str(crop_top) + '-' + str(crop_bottom) + ' cropped=' + str(cropped.size) + ' ratio=' + str(round((bottom_row - top_row) / 40.0, 2))",
        "with open('/tmp/crop_debug.log', 'w') as dbg:",
        "    dbg.write(debug_msg + '\\n')",
        "    dbg.write('row_variance=' + str(row_variance) + '\\n')",
        "",
        "# 转为base64（使用字符串拼接，避免f-string的{}冲突）",
        "buffer = io.BytesIO()",
        "fmt = 'PNG' if cropped.mode == 'RGBA' else 'JPEG'",
        "cropped.save(buffer, format=fmt, quality=90)",
        "b64 = base64.b64encode(buffer.getvalue()).decode()",
        "mime_type = 'png' if fmt == 'PNG' else 'jpeg'",
        "result = 'data:image/' + mime_type + ';base64,' + b64",
        "print(result)",
      ];

      const script = scriptLines.join("\n");

      // 将Python脚本写入临时文件再执行
      const tmpScript = "/tmp/crop_script_" + Date.now() + ".py";
      writeFileSync(tmpScript, script);
      console.log("[smartCrop] Python脚本已写入: " + tmpScript);

      const result = execSync('python3 "' + tmpScript + '" 2>&1', {
        encoding: "utf-8",
        timeout: 30000,
        maxBuffer: 50 * 1024 * 1024,
      });

      // 清理临时文件
      try { unlinkSync(tmpScript); } catch { /* ignore */ }

      const base64 = result.trim();
      console.log("[smartCrop] Python输出长度: " + base64.length);
      console.log("[smartCrop] base64开头: " + base64.substring(0, 50));

      if (base64.startsWith("data:image")) {
        console.log("[smartCrop] 裁剪成功，返回裁剪后的base64");
        resolve(base64);
      } else {
        console.log("[smartCrop] Python输出格式异常，回退到原始图片");
        const buffer = readFileSync(actualPath);
        const ext = actualPath.split(".").pop()?.toLowerCase() || "jpeg";
        const mime = ext === "png" ? "image/png" : "image/jpeg";
        resolve(bufferToBase64(buffer, mime));
      }
    } catch (err) {
      console.log("[smartCrop] 异常: " + (err as Error).message);
      // 出错时返回原始图片
      try {
        const actualPath = resolveImagePath(imagePath);
        if (actualPath) {
          const buffer = readFileSync(actualPath);
          const ext = actualPath.split(".").pop()?.toLowerCase() || "jpeg";
          const mime = ext === "png" ? "image/png" : "image/jpeg";
          resolve(bufferToBase64(buffer, mime));
        } else {
          resolve(null);
        }
      } catch {
        resolve(null);
      }
    }
  });
}
