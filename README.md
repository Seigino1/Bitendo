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

在项目目录运行 `python3 -m http.server 8000 --directory site`，打开 <http://localhost:8000>。网站无前端构建依赖。

`examples/` 存放内置互动作品的 HTML 模板。`tools/make_art.py` 绘制原创场景和切片条，`tools/build_examples.py` 生成内置作品。运行示例构建脚本需要 Pillow。公开投稿存放在 `site/works/`，目录由 `site/catalog.json` 管理。

## 部署

仓库启用 Issues 和 Actions，Pages 来源使用 GitHub Actions。发布工作流仅部署 `site/`。投稿工作流读取限定名称的文件、验证格式和尺寸，将互动 HTML 作为数据保存。管理员可以在目录和作品文件中移除投稿。
