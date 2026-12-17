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

## 首页 With AI 用量自动更新

首页只读取 `src/data/amp-usage.json` 和 `src/data/codex-usage.json`。Amp 定时任务负责同步，无需给 GitHub 或 Cloudflare 添加密钥，访客浏览器不会访问个人账户或 Mac。

### 首次启用

1. 经确认后，将面板和同步脚本发布到 `origin/main`，由现有 Cloudflare Pages Git 集成部署。
2. 在 [Amp 用量面板线程](https://ampcode.com/threads/T-01a2405d-c361-765a-b112-5aae794672bf)管理每日任务。任务在这个线程的 orb 中运行，Amp CLI 使用自动轮换的线程身份，无需自行创建访问令牌。
3. Mac 的 Amp runner 需在线。在 Mac 上用 Python 3.12 或更新版本运行已核对的 `scripts/codex_usage.py` 副本。专用目录为 `~/Library/Application Support/KangyuanBlogUsage`。在该目录执行 `umask 077; python3 -B codex_usage.py > codex-usage.json.tmp && mv codex-usage.json.tmp codex-usage.json`，通过 Amp 只传出汇总文件。不安装常驻服务。若更换统计脚本，需核对 Mac 与仓库的 SHA256，并更新任务中固定的校验值。
4. 任务只更新远程 `main` 已发布的面板数据，不会代为发布功能改动。首次发布 With AI 前仍按原有流程只更新 Amp。

### 更新规则

- 每天北京时间 **11:00**唤醒本线程。任务执行和部署需要时间，面板显示实际快照截止时间，而非承诺 11:00 准时上线。任务会使用 Amp 的模型与 orb 用量。
- 总量统计北京时间昨天所在自然月的月初至昨天。每月 1 日显示上月完整用量，2 日起显示新月累计。图表和模型占比保留截至昨天的七个完整自然日。月初早于图表首日时，额外查询一次补齐前段用量，每次同步最多查询八次。
- 使用官方 `amp usage --details --start … --end …`。原始报告仅在内存中处理，公开文件白名单只有来源、时间、月累计 tokens、每日 tokens、模型名称和模型 tokens。费用、余额、邮箱、对话信息不会写入快照或日志。
- Codex 只统计这台 Mac 的 `sessions` 和 `archived_sessions` 留存计数。用累计值校验增量，去掉重复上报和继承基线；缓存和推理分别已包含在输入与输出内。公开文件只含 `monthlyTokens` 和 `daily`（日期、tokens），不含会话标识、对话或费用。
- 两边日期相同时，首页按未取整的数字计算月累计与每日合计。模型占比只按 Amp 七日用量计算。若 Mac 离线，继续更新 Amp，保留 Codex 上次用量和日期，主数字和图表注明仅统计 Amp；下次成功同步时重新计算整个统计区间。
- 每次从最新的远程 `origin/main` 建立干净临时 worktree，执行同步、测试和构建，仅提交上述两个公开数据文件，经现有 Cloudflare Pages Git 集成发布。不混入本线程或其他人的改动。
- 查询失败、CLI 报告格式改变、合计不一致、构建失败或推送冲突时，保留上一份线上快照并在本线程报告。不强制推送，不自动修复或发布功能代码。
- 推送后检查 Cloudflare Pages 发布状态和线上快照时间；未确认部署成功时，不将“已推送”报告为“已上线”。可以在本线程要求暂停或修改定时任务。

手动同步时，先用 `npm run amp:sync` 更新 Amp，再用 `npm run codex:import -- <汇总文件路径>` 校验并导入同一截止日期的 Codex 数据。运行 `npm run amp:test` 和 `npm run build` 检查结果。这些命令不会自行提交或推送。
