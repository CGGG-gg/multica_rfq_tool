# 智能RQF生成助手

从商品截图（淘宝/京东详情页）通过AI自动提取物品信息，生成企业级RQF（报价请求）文档。

---

## 功能特性

- **图片上传**：支持拖拽/点击上传，最多5张商品截图
- **AI智能提取**：自动识别品名、规格、材质、尺寸、截面形状、公差、数量、表面处理等
- **结果编辑**：提取后可逐条编辑修正
- **RQF生成**：填写企业信息后一键生成专业报价请求文档
- **导出CSV**：可导出Excel表格发送给供应商

---

## 技术栈

- 前端：React 19 + TypeScript + Tailwind CSS + shadcn/ui
- 后端：Node.js + Hono + tRPC 11.x
- 数据库：MySQL + Drizzle ORM
- AI：Moonshot AI (Kimi) API - 支持图片输入

---

## 前置要求

| 软件 | 版本要求 | 检查命令 |
|------|---------|---------|
| Node.js | >= 20 | `node -v` |
| npm | >= 10 | `npm -v` |
| MySQL | 8.0+ (可选) | - |

Node.js下载：https://nodejs.org/zh-cn/download/

---

## Windows 快速开始

### 方法一：双击脚本（推荐）

1. 解压项目文件夹
2. 双击 `install.bat` — 一键安装依赖
3. 双击 `start.bat` — 一键启动项目
4. 浏览器打开 `http://localhost:3000`

> 如果安装失败，先双击 `reset.bat` 清理后再运行 `install.bat`

### 方法二：命令行

打开 PowerShell 或 CMD：

```powershell
cd app
npm install
npm run dev
```

浏览器访问 `http://localhost:3000`

---

## 演示模式

项目默认启用**演示模式**，无需配置API Key即可体验完整功能：

1. 首页点击上传区域 → 选择任意图片
2. 或直接进入 `http://localhost:3000/extract` 点击「加载演示数据」
3. 全选物品 → 点击「生成RQF文档」
4. 表单会自动填充演示数据 → 点击生成
5. 查看完整的RQF文档预览

---

## 接入真实AI（可选）

如需使用真实的Kimi AI识别图片：

1. 访问 https://platform.moonshot.cn 注册并获取API Key
2. 打开项目根目录的 `.env` 文件
3. 修改这一行：
   ```
   MOONSHOT_API_KEY=sk-你的真实API密钥
   ```
4. 重启项目即可

---

## 项目结构

```
app/
  src/              # 前端代码（页面、组件）
  api/              # 后端API（路由、服务）
  db/               # 数据库表定义
  contracts/        # 前后端共享类型
  uploads/          # 上传的图片存储
  .env              # 环境变量配置
  package.json      # 依赖配置
```

---

## 常见问题

### Q: 安装依赖报错 `npm error Exit handler never called`
**A:** 双击 `reset.bat` 清理缓存后重新运行 `install.bat`

### Q: 提示 `'vite' 不是内部或外部命令`
**A:** 依赖未安装成功，运行 `npm install` 或双击 `install.bat`

### Q: 启动后页面空白
**A:** 检查 `.env` 文件是否存在，如果不存在复制 `.env.example` 为 `.env`

### Q: 如何修改端口号？
**A:** 编辑 `package.json`，将 `"dev": "npx vite"` 改为 `"dev": "npx vite --port 8080"`

### Q: 如何停止服务？
**A:** 在命令行窗口按 `Ctrl + C`，然后输入 `Y` 确认

---

## 数据库说明

演示模式下**不需要**配置数据库，所有功能可正常使用。

如需启用数据库持久化：
1. 安装 MySQL 8.0+
2. 编辑 `.env` 中的 `DATABASE_URL`
3. 运行 `npm run db:push` 同步表结构

---

## 页面路由

| 页面 | 路径 | 说明 |
|------|------|------|
| 首页 | `/` | 上传商品截图 |
| 提取结果 | `/extract` | AI提取结果，可编辑 |
| RQF生成 | `/rqf` | 填写信息，生成文档 |
| 历史记录 | `/history` | 查看已生成的RQF |

---

## 许可证

MIT
