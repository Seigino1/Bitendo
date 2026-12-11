## 任务看板

- 项目：`github.com/Seigino1/Bitendo`（`workspace_key`）；调用需要 `project` 参数的 Bosun MCP 工具时使用该值。不要把本机绝对路径写入项目文件、任务契约或提交；工具返回的执行路径仅用于本机操作。
- 查询和写入任务优先使用 Bosun MCP。每次会话首次读取某个项目的任务前，先拉取该项目的任务台账，成功后再查询。
- 每次成功创建或修改任务后，立即推送该项目的任务台账，并确认推送成功。修改包括更新契约、评论、状态流转、验收和交付登记。
- 如果工具没有提供单独的拉取或推送操作，在对应时点调用 `task_sync`，传入同一 `project`，以返回的 `status` 为 `synced` 确认同步完成。若工具报错或返回其他状态，说明原因及尚未完成的拉取或推送。
- 创建任务时带 `idempotency_key`；修改已有任务前先用 `task_get` 获取 `version`，写入带 `expected_version` 和 `idempotency_key`。
- 使用 `task_packet` 读取完整任务契约（`description`，`goal` 为兼容别名）、验收标准、目标分支、代码基线和执行目录；进入 `in_progress` 后重新读取，在 `execution_root` 执行；默认隔离时确认 `worktree_ready=true`，关闭 Worktree 时该字段为 null。
- 任务契约统一写入 `description`，使用 Markdown 组织，建议包含 `## 现状`、`## 目标`、`## 范围`、`## 非目标`；按任务复杂度取舍，不强制空章节。验收标准独立写入 `acceptance`，不要仅写在正文里。
- 更新完整契约前先读取当前全文并保留仍有效的边界；提交 `description` 时同时传 `non_goals: []` 清理旧独立字段。新建时非目标直接写入正文，不再传独立列表。
- 评论正文支持 Markdown Lite（标题、列表、引用、强调、行内代码、代码块、链接），限 1–4000 字符。
- 仅在 `in_review` 逐项验收。普通项目 Agent 用 `task_check_done` 传本项 AC-ID（`acceptance_id`）、`checked: true`、`idempotency_key` 和结构化 `evidence`，一次写入勾选、依据和评审轮次。撤销传 `checked: false`。契约要求独立评审时，先取得实际结论，可由另一 Agent 提供。
- 需证据项必须提交 JSON：`acceptance_id`、`summary`、命令与结果或 artifact/manifest、真实 commit、RFC 3339 `observed_at`。评审授权独立于仓库 push/merge；进度评论不会成为证据。专用执行会话至多提交待验收；headless 评审可用 reviewer token 与 `bosun task_review` / `task_complete`。
- 状态流为 `todo → in_progress → in_review → done`；进入 `in_progress` 会认领任务并清空全部验收勾选（包括返工）。共享领取项目可在回执及 Packet 中查看 `ordinary_claim`，Harness 的实际执行绑定见 `managed_execution`。Agent 结项须核实非空验收清单。新建调研、评审等只按验收交付的任务可指定 `requires_git_delivery=false`；默认要求 Git 交付。
- 任务级自动执行开关 `auto_run` 默认为 `false`；新建或拆解任务时保持默认关闭，仅在用户明确要求后台自动执行或 DAG 编排发车且契约与验收标准完整时才设为 `true`。开启 `auto_run=true` 且处于 `todo`、前置依赖（`depends_on`）满足的任务会被已开启自动拉取的设备自动认领执行；DAG 上游进入 `done`，或进入 `in_review` 且无硬性阻断（需 Git 交付时代码已合入目标分支）即自动解锁下游，最后集中验收。当前会话中由人直接让 Agent 动手执行的任务走普通领取，不开启 `auto_run`。
- 执行记录用 `task_comment` 写入；需要 Git 交付时，自行 merge/push 后用 `task_deliver` 登记提交；MCP 结项时核实远端，和 Worktree 策略无关。不要直接修改 `.taskboard/` YAML 或绕过 MCP 改状态。
- 人可能同时在看板拖动或编辑；不要覆盖未确认的本地改动。

## 发布到 Cloudflare Pages

生产站点为 <https://bitendo.online>，对应 Cloudflare Pages 项目 `bitendo`（`bitendo.pages.dev`）。日常提交和投稿随 `main` 推送到 GitHub。需要上线时，推送一个新的 `deploy-*` 标签。GitHub Actions 工作流 `.github/workflows/cloudflare.yml` 会确认标签指向的提交已进入 `main`，然后直接上传该提交的 `site/` 静态文件。

发布时先确认本地 `main` 指向要上线的提交，再选择一个未使用的标签名。以下以 `deploy-v1.2.0` 为例，主分支和标签在同一次推送中更新：

```sh
git tag deploy-v1.2.0 main
git push --atomic origin main refs/tags/deploy-v1.2.0
```

在 GitHub Actions 中确认该标签的 `Deploy Bitendo to Cloudflare Pages` 运行成功，再通过生产域名核对首页和 `/catalog.json` 与标签版本一致。工作流从 GitHub 仓库变量 `CLOUDFLARE_ACCOUNT_ID` 和仓库密钥 `CLOUDFLARE_API_TOKEN` 读取部署凭据，令牌需要目标账户的 Pages 编辑权限。

