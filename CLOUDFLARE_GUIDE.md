# Cloudflare Pages 点赞功能绑定指南

你的博客现在支持在 Cloudflare Pages 上直接运行点赞后端。为了让它工作，你需要在 Cloudflare 控制面板进行一次性配置：

### 配置步骤

1. **创建 KV 命名空间**：
   - 登录 [Cloudflare Dashboard](![alt text](image.png))。
   - 点击 **Workers & Pages** -> **KV** -> **Create a namespace**。
   - 名字建议叫 `blog-likes-kv`。

2. **绑定到项目**：
   - 进入你的 **Pages 项目** 详情页。
   - 点击 **Settings (设置)** -> **Functions (函数)**。
   - 滚动到 **KV namespace bindings (KV 命名空间绑定)** 区域。
   - 点击 **Add binding (添加绑定)**。
   - **Variable name (变量名)**：必须填 `BLOG_LIKES`（大写，代码中调用的就是这个名）。
   - **KV namespace (KV 命名空间)**：选择你刚才创建的 `blog-likes-kv`。
   - **重要**：记得在 **Production (生产)** 和 **Preview (预览)** 环境都添加这个绑定。

3. **重新部署**：
   - 配置完成后，再次推送代码或手动触发一次部署。

### 验证
部署成功后，你可以访问你的博客，点击大拇指。如果配置正确，你的点赞将永久存储在 Cloudflare 边缘网络中。

你可以通过访问以下路径查看统计数据：
`https://your-domain.com/api/stats`

## 首页 Amp 用量自动更新

首页仅展示公开统计快照，数据位于 `src/data/amp-usage.json`。使用 Amp 自带定时任务，不使用 GitHub Actions；无需给 GitHub 或 Cloudflare 添加 Amp 密钥，也不会从访客浏览器调用 Amp。

### 首次启用

1. 经确认后，将面板和同步脚本发布到 `origin/main`，由现有 Cloudflare Pages Git 集成部署。
2. 在 [Amp 用量面板线程](https://ampcode.com/threads/T-01a2405d-c361-765a-b112-5aae794672bf)管理每日任务。任务在这个线程的 orb 中运行，Amp CLI 使用自动轮换的线程身份，无需自行创建访问令牌。
3. 定时任务只更新已经发布的面板数据。如果远程 `main` 尚未包含面板或脚本，任务会报告等待首次发布，不会代为发布本线程未提交的功能改动。

### 更新规则

- 每天北京时间 **11:00**唤醒本线程。任务执行和部署需要时间，面板显示实际快照截止时间，而非承诺 11:00 准时上线。任务会使用 Amp 的模型与 orb 用量。
- 总量统计北京时间昨天所在自然月的月初至昨天。每月 1 日显示上月完整用量，2 日起显示新月累计。图表和模型占比保留截至昨天的七个完整自然日。月初早于图表首日时，额外查询一次补齐前段用量，每次同步最多查询八次。
- 使用官方 `amp usage --details --start … --end …`。原始报告仅在内存中处理，公开文件白名单只有来源、时间、月累计 tokens、每日 tokens、模型名称和模型 tokens。费用、余额、邮箱、对话信息不会写入快照或日志。
- 总量包含输入、输出和缓存。模型占比与图表使用同一组每日数据，逐日核对模型合计，不用费用推算 tokens。
- 每次从最新的远程 `origin/main` 建立干净临时 worktree，执行同步、测试和构建，仅提交 `src/data/amp-usage.json`，经现有 Cloudflare Pages Git 集成发布。不混入本线程或其他人的改动。
- 查询失败、CLI 报告格式改变、合计不一致、构建失败或推送冲突时，保留上一份线上快照并在本线程报告。不强制推送，不自动修复或发布功能代码。
- 推送后检查 Cloudflare Pages 发布状态和线上快照时间；未确认部署成功时，不将“已推送”报告为“已上线”。可以在本线程要求暂停或修改定时任务。

本地已登录 Amp CLI 时可以运行 `npm run amp:sync` 更新快照，随后运行 `npm run amp:test` 和 `npm run build`。这些命令不会自行提交或推送。
