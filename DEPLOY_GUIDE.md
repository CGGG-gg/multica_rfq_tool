# 智能RQF生成助手 - 部署指南

## 项目概述

本项目是一个全栈Web应用，用户上传商品截图（如淘宝详情页），AI自动提取物品信息（名称、规格、尺寸、材质等），生成企业级RQF（报价请求）文档。

## 技术栈

- **前端**: React 19 + TypeScript + Tailwind CSS + shadcn/ui
- **后端**: Node.js + Hono + tRPC 11.x
- **数据库**: MySQL + Drizzle ORM
- **AI服务**: Moonshot AI (Kimi) API - 支持图片输入
- **认证**: Kimi OAuth 2.0

## 本地开发环境

### 前置要求
- Node.js 20+
- MySQL 8.0+
- Moonshot AI API Key（从 https://platform.moonshot.cn 获取）

### 1. 克隆项目并安装依赖

```bash
cd /mnt/agents/output/app
npm install
```

### 2. 配置环境变量

编辑 `.env` 文件：

```env
# 数据库（已预配置，如需修改请替换）
DATABASE_URL=mysql://用户名:密码@主机:端口/数据库名

# Moonshot AI API Key（必填）
MOONSHOT_API_KEY=sk-你的API密钥

# OAuth认证（已预配置）
APP_ID=xxx
APP_SECRET=xxx
VITE_APP_ID=xxx
VITE_KIMI_AUTH_URL=https://auth.kimi.com
```

### 3. 初始化数据库

```bash
npm run db:push
```

### 4. 启动开发服务器

```bash
npm run dev
```

访问 http://localhost:3000

## 生产部署

### 方式一：Docker部署（推荐）

创建 `Dockerfile`:

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --production
COPY . .
RUN npm run build
EXPOSE 3000
CMD ["npm", "start"]
```

构建并运行:

```bash
docker build -t rqf-generator .
docker run -p 3000:3000 --env-file .env rqf-generator
```

### 方式二：直接部署到服务器

1. **构建生产包**

```bash
npm run build
```

2. **设置生产环境变量**

确保 `.env` 中的 `DATABASE_URL` 指向生产MySQL数据库。

3. **运行数据库迁移**

```bash
npm run db:migrate
```

4. **启动生产服务**

```bash
npm start
```

### 方式三：部署到云平台

#### 部署到Vercel/Netlify（前端）+ 云服务器（后端API）

1. 前端构建后会生成 `dist/public/` 目录，可直接部署到静态托管服务
2. 后端需要部署到支持Node.js的云服务（如AWS EC2、阿里云ECS、腾讯云等）

#### 部署到阿里云ECS（完整部署示例）

```bash
# 1. 购买ECS实例（推荐2核4G以上）
# 2. 安装Node.js 20+
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# 3. 安装MySQL
sudo apt-get install mysql-server

# 4. 上传项目代码到 /opt/rqf-generator
# 5. 安装PM2进程管理器
npm install -g pm2

# 6. 启动服务
pm2 start dist/boot.js --name rqf-generator
pm2 save
pm2 startup
```

## 微信小程序适配

当前项目为Web版本，要适配微信小程序，需要：

### 方案1：使用Taro框架（推荐）

1. 安装Taro:
```bash
npm install -g @tarojs/cli
```

2. 创建Taro项目，将前端代码迁移到Taro框架
3. 使用同一份后端API（`http://你的服务器地址/api/trpc`）
4. Taro的 `chooseMedia` API替代Web的文件上传
5. Taro的 `request` API替代tRPC（或使用tRPC的httpBatchLink）

### 方案2：微信小程序原生开发

1. 创建小程序项目
2. 使用 `wx.chooseMedia` 选择图片
3. 使用 `wx.uploadFile` 或 `wx.request` 调用后端API
4. 复用后端API接口（无需改动后端代码）

### 小程序需要修改的API端点

在小程序中，将tRPC的url配置改为你的服务器地址：

```typescript
// src/providers/trpc.ts
const trpcClient = createTRPCClient<AppRouter>({
  links: [
    httpBatchLink({
      url: 'https://你的域名/api/trpc', // 修改这里
    }),
  ],
});
```

## 关键配置文件说明

| 文件 | 说明 |
|------|------|
| `.env` | 环境变量配置（数据库、API Key等） |
| `db/schema.ts` | 数据库表结构定义 |
| `api/router.ts` | tRPC路由注册 |
| `api/upload-router.ts` | 图片上传和AI提取API |
| `api/rqf-router.ts` | RQF文档管理API |
| `api/services/ai-extraction.ts` | Moonshot AI调用服务 |
| `src/App.tsx` | 前端路由配置 |

## 数据库表结构

| 表名 | 说明 |
|------|------|
| `users` | 用户表（OAuth认证） |
| `image_uploads` | 图片上传记录 |
| `extracted_items` | AI提取的物品信息 |
| `rqf_documents` | RQF文档 |

## API接口列表

### 上传模块 (upload)
- `upload.uploadAndExtract` - 上传图片并AI提取
- `upload.uploadOnly` - 仅上传图片
- `upload.extractFromUpload` - 对已有图片提取
- `upload.list` - 获取提取历史
- `upload.updateItem` - 更新提取信息
- `upload.deleteItem` - 删除提取记录

### RQF模块 (rqf)
- `rqf.create` - 创建RQF文档
- `rqf.list` - 获取RQF列表
- `rqf.getById` - 获取RQF详情
- `rqf.update` - 更新RQF信息
- `rqf.updateStatus` - 更新RQF状态
- `rqf.delete` - 删除RQF
- `rqf.exportExcel` - 导出为Excel数据

### 认证模块 (auth)
- `auth.me` - 获取当前用户信息
- `auth.logout` - 退出登录

## 常见问题

### Q: Moonshot API Key如何获取？
A: 访问 https://platform.moonshot.cn 注册账号，创建API Key。

### Q: 支持哪些图片格式？
A: PNG、JPG、JPEG、WebP，最多同时上传5张。

### Q: 可以提取哪些信息？
A: 物品名称、规格型号、材质、长/宽/高尺寸、截面形状、公差、数量、表面处理等。

### Q: RQF文档可以导出为什么格式？
A: 当前支持CSV表格导出（可直接用Excel打开），以及HTML预览/打印。

## 联系与支持

如有问题，请参考：
- Moonshot AI文档: https://platform.moonshot.cn/docs
- tRPC文档: https://trpc.io/docs
- Drizzle ORM文档: https://orm.drizzle.team/docs
