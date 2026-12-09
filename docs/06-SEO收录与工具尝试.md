## SEO 收录与建站工具尝试（2026-11-30）

> 资料来源：`docs/会话记录/mikomiko.md`（含 2026-12-01 ~ 12-03 的上下文摘要与操作日志）、`docs/会话记录/安装OJO并验证结果.md`（2026-11-30）、以及同目录下与 SEO 直接相关的补充记录（`网站全面检查遗漏问题.md`、`网页上线部署.md`）。凡记录中没有的细节，一律标注『会话未记录』或『待用户确认』，不补数字。

### 一、站点 SEO 现状（构建层 + 线上实测）

站点的 meta、robots、sitemap 全部由 `tools/build.mjs` 在 `npm run build` 时生成，产物在 `dist/`，再用 `npx wrangler deploy` 发到 Cloudflare Worker。

| 项目 | 记录中的实际状态 |
|---|---|
| `sitemap.xml` | build 输出 **61 条**（10 个页面 + 51 个产品页 `/p/<slug>`）；补上 5 个 SEO 落地页后，线上实测 **66 个 URL 全部 200** |
| 5 个 SEO 落地页 | `cat-eye-press-on-nails`、`french-tip-press-on-nails`、`christmas-press-on-nails`、`new-years-eve-press-on-nails`、`mocha-cat-eye-press-on-nails` |
| `robots.txt` | `Allow: /`、`Disallow: /bag`、`Disallow: /success`、`Sitemap:` 指向 `/sitemap.xml`（200） |
| canonical | 全站 OK；站内链接统一改用**无扩展名** canonical URL，`.html` 形式由 307 改为 **301**（`_redirects` 补 16 条显式 301） |
| `lastmod` | 初版 sitemap **没有** `lastmod`；后续已补，取值用真实源文件 mtime |
| OG / Twitter | `build.mjs` 注入 `og:title` / `og:description` / `og:image` / `twitter:card` / `canonical`，产品页用各自图片；`og:image` 初版 1024×640，后重做为 **1200×630** 社交卡；meta description 由 `metaFor()` 在构建期注入，**改 HTML 源不生效，必须改 `build.mjs`** |
| `og:url` | 『会话未记录』— 记录里只提到上述几项，没有 og:url 的字段核对结论 |
| 结构化数据 | 产品页 **Product JSON-LD 规范**（sku / price 29.99 / InStock / brand Miko Miko）；首页初检 **0 个 JSON-LD**，后续补了 **Organization + WebSite**；collection 页的 ItemList 只是建议，未见落地 |
| GA4 | `G-64RYBNZGWF`（`assets/tracking.js`，构建后带 hash，如 `?v=3b06c17e`）；后加 consent 门控——**点 Accept 前 GA4 完全不加载**，实测 `gtagBefore:false` → 接受后加载 |
| 其它 | favicon 182KB → 29KB；补 HSTS + CSP + Permissions-Policy + XFO DENY；http→https 301、www→apex 301 正常 |

### 二、Google Search Console：记录里能确认的与没有的

**能确认的部分：**

1. **属性与账号**：属性 `mikomikonails.com`，由用户本人使用 Google 账号登录（账号侧动作约定为「不由 Hermes 代点」）。
2. **验证方式**：2026-12-01 的 DNS 核查显示，裸域 `mikomikonails.com` 的 TXT 记录中含 **`google-site-verification`**，即属主验证走的是 DNS TXT 这条路；同一 TXT 里还有 `v=spf1 include:_spf.mx.cloudflare.net ~all`。
3. **待办口径**：`REMAINING.md` 与多份会话小结都把「Google Search Console：提交 sitemap `https://mikomikonails.com/sitemap.xml`」和「Bing Webmaster Tools：同上」列为**用户侧待办**（⬜ 待你），而不是已完成项。
4. **可提交的资产已就绪**：`/sitemap.xml` 线上可取且 200，66 个 URL 全部 200 —— 提交 sitemap 的前置条件在记录中已验证。

**记录里没有的部分（不编造）：**

- Sitemap 实际**提交成功的回执**、提交时间、状态（Success / Couldn't fetch）——『会话未记录』。
- 逐条「请求编入索引」（URL Inspection）的操作与结果——『会话未记录』。
- **Coverage / 页面索引报表**的具体条目与数量——『会话未记录』。
- **Performance（点击量、曝光量、CTR、平均排名）**的任何数字——记录中完全没有，本文不写数字，『待用户确认』。

如需补齐，标准路径是：Search Console → Sitemaps 填 `sitemap.xml` → URL Inspection 对首页与 5 个落地页请求编入 → 2–3 天后看 Pages/Performance 报表。

### 三、后续建议清单（均出自会话中助手给过的条目）

- [x] sitemap 补 `lastmod`（真实源文件 mtime）——已做
- [x] 首页补 `Organization` / `WebSite` JSON-LD——已做
- [x] `og:image` 改 1200×630、favicon 压缩、补安全头——已做
- [ ] collection 页补 `ItemList` JSON-LD——建议，未落地
- [ ] `og:url` 字段核对——记录未提及，建议自查
- [ ] Search Console 提交 sitemap + 逐页请求编入；Bing Webmaster Tools 同步提交——待用户
- [ ] GA4 实时数据确认（打开 Miko Miko 属性看实时访问）——待用户
- [ ] 产品主图重拍/重裁（holiday 9 款优先），影响图片搜索与 OG 卡片观感——需用户提供素材

### 四、OJO 可视化建站工具尝试（2026-11-30）

**目标**：用 OJO 优化并美化 mikomikonails.com。

**安装**：当前工具是 Hermes Agent（非 Codex / Claude Code），只走 `--agent other` 分支：

```bash
npx -y github:irise-studio/ojo-plugin#main install --agent other \
  --allow-git=all --skills-dir ~/.hermes/skills
```

两个卡点及处理：npm 12 默认 `allow-git=none`，原命令被 `EALLOWGIT` 拒绝 → 仅本次临时加 `--allow-git=all`，**未改用户 npm 配置**；Hermes 只扫 `~/.hermes/skills`（默认 `~/.agents/skills` 不被扫描）→ 用 `--skills-dir` 指过去。结果：`ojo` **2.0.3** 可用，四个 skill 落地 —— `convert-to-ojo`、`build-irise-prototype`、`generate-irise-snapshots`、`ojo-workspace`（需开新会话才会出现在 skills 列表）。

**登录**：远程能力需 `ojo auth login`。执行 `ojo auth login --mode web --no-open --json` 后返回一次性登录链接（`redirect_uri` 指向本机 `127.0.0.1:38473/callback`，`state` 值 [REDACTED]，10 分钟有效），用户在浏览器完成授权，后台进程回 `authenticated: true`。随后 `ojo project list` 返回 **0 个项目**（账号为空）。

**阻塞点**：

1. **无真实 OJO 导出**：本机没有 OJO 导出目录或 zip，也没有 `prototype/` 工作区；空项目同步下来没有源码，不能当脚手架，而 skill 禁止自己造一套运行时去过门禁。
2. **AUTH_REQUIRED**：登录前 `ojo project list` 直接返回 `AUTH_REQUIRED`，上传/远程美化都做不了；登录后该报错消失但账号无项目。
3. **本地素材缺失**：源站是 `/Users/mlovolm/miko-miko-nails-fixed.html`（2686 行单文件，Tailwind CDN + 页内脚本，非 React），旁边没有 `assets/`，`assets/logo-icon.png` 本地缺失，商品图走 `mikomikonails.com` 远程地址。

**结论**：预检判定 `adaptation_required`，转换未开始，**源 HTML 一行未改**，任务停在此处，后续未推进。

**下一步（若要继续）**：用户本人跑 `ojo auth login` 确认登录态 → 在 ojo.art 生成任意原型 → 右上角 Export Code → 解压后把目录路径交回 → 才会把美甲站转成副本上传、由 OJO 出美化方案，方案经用户确认后才动视觉。

### 五、状态小结

| 事项 | 状态 |
|---|---|
| sitemap / robots / canonical / Product JSON-LD / GA4 | ✅ 已就绪并线上验证 |
| lastmod、Organization/WebSite JSON-LD、og:image、favicon、安全头 | ✅ 已补 |
| GSC 提交 sitemap 与收录结果 | ⬜ 待用户；具体回执『会话未记录』 |
| OJO 美化 | ⛔ 未推进（缺真实导出 + 素材缺失） |
