# Miko Miko · 手绘穿戴甲独立站（mikomikonails.com）

> 站点源码 + 全部建站会话归档（2026-11 → 2026-12）
> 线上地址：<https://mikomikonails.com>

手绘凝胶穿戴甲（press-on nails）跨境电商独立站。纯静态页面 + Cloudflare Worker
（静态资源绑定 + 4 个 API 路由）+ Stripe Checkout 收款，Wrangler 构建部署。

本仓库把**站点源码**与**相关 Hermes 会话记录 / 体检报告 / 部署手册**放在一起，方便
回溯「当初为什么这么改」。

---

## 目录

| 路径 | 内容 |
|---|---|
| `index.html` 等 `*.html` | 站点页面（home / collection / product / bag / box / sizing / care / about / contact / privacy / terms / success / 404） |
| `design/iterations/` | 首页设计迭代快照 `index-v2` → `index-v13-chanel`（最终版为 v13） |
| `assets/` | 图片、产品目录 `sets.js`、购物车 `cart.js`、货币、追踪、Cookie 同意等前端脚本 |
| `worker.js` | Cloudflare Worker 入口：静态资源 + API 路由 |
| `functions/api/` | Pages 适配层：`checkout.js`、`stripe-webhook.js` |
| `shared/` | 与运行时无关的业务逻辑：结账、邮件、订单、webhook |
| `server/checkout.py` | 早期本地结账原型（未上线） |
| `tools/` | `build.mjs`（构建 dist）、`deploy.sh`、`deploy-domain.sh`、`stripe-setup.sh` |
| `tests/` | 结账逻辑单测 `checkout.test.mjs` |
| `DEPLOY.md` | 英文部署手册（原始文档） |
| `REMAINING.md` | 2026-12-03 的未完成清单（账号侧待办） |
| `docs/` | 中文文档：项目总览、建站历程、体检报告、修复记录、部署运维、设计演进、SEO、会话记录原文 |

## 文档索引

- [docs/00-项目总览.md](docs/00-项目总览.md) — 业务、架构、数据流、关键约定
- [docs/01-建站历程.md](docs/01-建站历程.md) — 2026-11 需求调研到上线的里程碑
- [docs/02-全站体检报告.md](docs/02-全站体检报告.md) — 2026-12-06 全站 26 项问题体检
- [docs/03-修复与上线记录.md](docs/03-修复与上线记录.md) — 26 项问题的修复与线上验证
- [docs/04-部署运维手册.md](docs/04-部署运维手册.md) — 构建、发布、回滚、密钥管理、邮件配置
- [docs/05-设计演进与上线.md](docs/05-设计演进与上线.md) — 首页 v2→v13 设计取向与域名上线
- [docs/06-SEO收录与工具尝试.md](docs/06-SEO收录与工具尝试.md) — Search Console 收录、OJO 工具尝试
- [docs/会话记录/](docs/会话记录/) — 7 个相关会话的原始消息归档（含时间戳）
- [docs/证据截图/](docs/证据截图/) — 体检与验收阶段的精选截图

## 技术栈

| 层 | 选型 |
|---|---|
| 前端 | 原生 HTML + CSS + ES Module，无框架、无构建期依赖 |
| 托管 | Cloudflare Worker（`wrangler.jsonc`，`ASSETS` 绑定 `./dist`，`run_worker_first: true`） |
| 支付 | Stripe Checkout（服务端定价，客户端只传 `slug/size/shape/qty`） |
| 邮件 | Cloudflare Email Sending（绑定 `EMAIL`） |
| 分析 | GA4 `G-64RYBNZGWF`，受 Cookie 同意门控 |
| 构建 | `node tools/build.mjs` → `dist/` |

## 快速开始

```bash
npm install
npm run build     # 生成 dist/
npm run dev       # 本地 http://127.0.0.1:8788（含 API 模拟）
npm run deploy    # wrangler deploy（生产需先 wrangler login）
```

密钥不入库：`STRIPE_SECRET_KEY` 走 `wrangler secret put`，`CLOUDFLARE_API_TOKEN` 放在
`chmod 600` 的 `.cf-token` 里，由 `tools/deploy.sh` 读取。详见 [docs/04-部署运维手册.md](docs/04-部署运维手册.md)。

## 说明

- `functions/_catalog.js` 由 `tools/build.mjs` 从 `assets/sets.js` 自动生成，**不要手改**；改价只改 `sets.js`。
- 价格在浏览器端只用于展示，服务端 `_catalog.js` 才是权威，因此篡改请求无法改价。
- `dist/`、`node_modules/`、`.dev.vars`、`.stripe-key`、`.cf-token` 已在 `.gitignore` 中排除。
- 本仓库不含任何密钥、`.dev.vars` 实际值或 Stripe 密钥。

## License

源码与文档仅用于该店铺自身运营与存档，未授权第三方商用。
