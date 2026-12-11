# Bitendo MCP

在 `mcp` 目录执行 `npm ci`。在 MCP 客户端中添加 stdio 服务，命令为 `node`，参数为此目录下 `server.js` 的绝对路径。需要 Node 22 或以上版本。默认上传到 `https://bitendo.online`，`BITENDO_ORIGIN` 可指定开发站点。

`create_draft` 接收本地 `file` 路径、`title`、`description`、分区 `category`（`games`、`models`、`other`）、模型层数 `layers` 和可选的 PNG `cover` 路径。工具把文件内容上传到草稿服务，返回的私密链接可交给作者试玩并认领。
