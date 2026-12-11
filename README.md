# Bitendo

面向 sprite-stacking 创作者的中文作品社区。[访问网站](https://seigino1.github.io/Bitendo/)

| 分区 | 在线体验 | 下载内容 |
| --- | --- | --- |
| 游戏体验（首页） | 使用键盘或触屏游玩 | 自包含 HTML 游戏 |
| 像素模型 | 拖动或自动旋转切片模型 | 横排 PNG 切片条，文件名含层数 |
| 其他像素 | 体验作者编排的 3D 讲解、拆解和互动展览 | 自包含 HTML 展示 |

## 分享作品

1. 在网站点击「上传作品」，选择分区、填写介绍并选择文件。可添加 PNG 封面，使用「本地预览」检查效果。
2. 点击「准备投稿」。小作品可用预填链接直接到 GitHub 确认提交。较大的作品先保存生成的 ZIP，再拖入 GitHub 投稿正文。等附件链接出现后提交 Issue。
3. GitHub Actions 检查文件后，将作品加入公共目录并发布到 GitHub Pages。作者名取自投稿账号。浏览、游玩和下载无需登录。

作品上限 8 MiB，封面上限 1 MiB。游戏和展示须将图片、字体、脚本等资源内嵌在 UTF-8 HTML 中。播放器在隔离的 iframe 中运行，禁止外部资源请求。切片模型须为静态 PNG，1 至 128 层从左向右、从底到顶排列。上传者应拥有公开展示和分发作品的权利。

## 本地运行

匿名草稿服务使用 Cloudflare Worker、SQLite Durable Object 和私有 R2 桶。在 Node 24 下运行 `npm ci`，分别运行 `npm run dev:sandbox` 和 `npm run dev`，访问 `http://localhost:8787`。两个开发进程使用本地资源。`npm test` 检查服务端校验、配额和过期清理；`node tools/browser-drafts.mjs <测试站点源>` 使用已安装的 Chrome 从两个独立会话试玩三类作品。测试 Worker 的站点、播放器与 R2 绑定见 `wrangler.jsonc` 和 `worker/sandbox.jsonc`。

草稿服务接收 `POST /api/drafts` 的 multipart 表单，字段为 `title`、`description`、`category`、`layers`、`file` 及可选的 `cover`，成功返回 `url` 和毫秒时间戳 `expires`。浏览器从链接片段取得凭证，经 Bearer 请求获取元数据与文件。草稿不加入静态目录。独立播放器只接收作品字节，不持有链接凭证。静态部署仍可使用原有 GitHub 投稿流程。

在动态站点中，通过作品的私密链接使用 GitHub 或 Google 登录 Clerk。认领后可在「我的作品」中确认发布、上传新版或下架。公开分享链接始终指向作者确认发布的版本。管理员从「我的作品 → 审核公开作品」试玩并收录当前版本，可下架整件作品、检查修订版并恢复访问。用 Worker 配置 `CLERK_ISSUER` 指定开发实例，`ADMIN_USERS` 为逗号分隔的 Clerk 用户 ID，仅服务端读取。内置静态作品和动态收录的作品在首页共同展示。运行 `node tools/browser-catalog.mjs <测试站点源>` 可检查内置作品的浏览、互动和实际下载内容。

在项目目录运行 `python3 -m http.server 8000 --directory site`，打开 <http://localhost:8000>。网站无前端构建依赖。

`examples/` 存放内置互动作品的 HTML 模板。`tools/make_art.py` 绘制原创场景和切片条，`tools/build_examples.py` 生成内置作品。运行示例构建脚本需要 Pillow。公开投稿存放在 `site/works/`，目录由 `site/catalog.json` 管理。

## 部署

生产首页由 Pages 提供。生产 API 使用 `worker/production.jsonc`，独立播放器使用 `worker/sandbox.jsonc` 的 `production` 环境。在已登录目标 Cloudflare 账户的环境运行 `npm ci`、`npx wrangler deploy -c worker/sandbox.jsonc --env production` 和 `npx wrangler deploy -c worker/production.jsonc`。确认 `/api/drafts/config` 返回生产配置后再推送 Pages 标签。管理员通过 `npx wrangler secret put ADMIN_USERS -c worker/production.jsonc` 配置，值为生产 Clerk 用户 ID。开发站和生产站使用各自的 R2 桶与 Durable Object。

仓库启用 Issues 和 Actions，Pages 来源使用 GitHub Actions。发布工作流仅部署 `site/`。投稿工作流读取限定名称的文件、验证格式和尺寸，将互动 HTML 作为数据保存。管理员可以在目录和作品文件中移除投稿。

Cloudflare Pages 项目 `bitendo` 由 GitHub Actions 发布。推送新的 `deploy-*` 标签时，工作流检查该提交已经进入 `main`，然后将该版本的 `site/` 发布到生产环境。新投稿随下一个部署标签上线。仓库变量 `CLOUDFLARE_ACCOUNT_ID` 指定账户，仓库密钥 `CLOUDFLARE_API_TOKEN` 需要该账户的 Pages 编辑权限。

在本地 `main` 上为当前提交选择一个新标签，连同主分支一起推送。例如：

```sh
git tag deploy-v1.2.0
git push --atomic origin main refs/tags/deploy-v1.2.0
```
