# Miko Miko — 剩余未完成清单

> 生成日期：2026-12-03（发货时间 15–20 天 + Perfect-fit 修复部署后）
> 线上：https://mikomikonails.com（版本 acd184ee-6503-4056-bda1-9d9f7ac7ab21）

---

## 已上线并验证 ✅

- 全部页面 200（home / about / product / collection / contact / care / bag / sizing / box / terms / success / privacy）
- 发货时间：15–20 天（门到门，tracked）— 全站统一，无 48h 残留
- GA4：`G-64RYBNZGWF`（assets/tracking.js）
- Stripe 配置在 Worker（`/api/checkout` 已通过配置检查，返回「Bag is empty」而非 503）
- 订阅接口正常（非法邮箱 400；合法邮箱 200 + 页面内显示 FIRST15）
- 联系接口正确拒绝 GET（405）

---

## 你这边还要做（账号侧，我不替你点）

### 1. Resend 邮件发送（订阅邮件当前发不出去，`emailed:false`）

- [ ] Resend Dashboard 创建 API key（`re_...`）
- [ ] 本地执行：`npx wrangler secret put RESEND_API_KEY`（从提示框粘贴，不要写进文件）
- [ ] Resend Dashboard 验证域名 `mikomikonails.com`（当前 `send.mikomikonails.com` 的 DNS 记录是 Amazon SES 风格的，不是 Resend——先确认是否要改）
- [ ] 发一封真实订阅邮件确认收到

### 2. 真实下单验证（Stripe end-to-end）

- [ ] 在 Stripe Dashboard 确认 webhook 指向 `https://mikomikonails.com/api/stripe-webhook`
- [ ] 下一笔真实测试订单，确认 webhook 收到并完成
- [ ] 可选：创建 `FIRST15` 优惠码（邮件里的码不会自动生效；checkout 通过 API 动态建券）

### 3. GA4 实时数据确认

- [ ] 打开 GA4（Miko Miko，绑定 https://mikomikonails.com）看实时数据，确认页面访问被记录

### 4. Google / Bing 站长工具

- [ ] Google Search Console：提交 sitemap `https://mikomikonails.com/sitemap.xml`
- [ ] Bing Webmaster Tools：同上

---

## 已知提醒

1. **FIRST15 码不会自动在 Stripe 生效**：邮件里的码只是展示；checkout 通过 API 动态创建折扣券。
2. **tracking.js 占位实现**：空 ID 时不注入任何追踪脚本。
3. **不要把任何 secret 写进 tracked 文件**：一律 `wrangler secret put`。
4. **账号侧动作不由 Hermes 代点**：域名验证、发件人验证、支付方案升级——你亲自在控制台完成。

---

## 快速状态总览

| 项目 | 状态 |
|---|---|
| 发货时间 15–20 天（线上） | ✅ 完成（acd184ee） |
| Perfect-fit → Free fit replacements | ✅ 完成（acd184ee） |
| GA4 `G-64RYBNZGWF` | ✅ 完成 |
| Stripe 配置 | ✅ 已配（需你验证下单） |
| Resend API key + 域名验证 | ⬜ 待你 |
| 真实订单 + 真实邮件验证 | ⬜ 待你 |
| GA4 实时数据确认 | ⬜ 待你 |
| Search Console / Bing 提交 | ⬜ 待你 |
