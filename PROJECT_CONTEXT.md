# Mika 项目上下文（给新设备/新会话接手用）

> 这份文件随代码存在 GitHub 仓库里。换电脑后 clone 仓库，让 WorkBuddy 先读这个文件，就能接上进度。
> 敏感信息（服务器 SSH 密码、GitHub token）**不在仓库里**，需要时由小也单独提供。

## 一、项目是什么

沉浸式星空社交网站「Mika」。单文件前端 `index.html`（原生 Canvas + 2D 伪 3D）+ 零依赖 Node 后端 `server.js`（原生 http/https，数据存 `data.json`）。

- 线上地址（**用这个，别用 IP**）：`https://t-mk.com/mika`
  - 域名解析到 Lighthouse 服务器，用 Let's Encrypt 正规证书。
  - 用 IP `https://124.156.186.37/mika` 会撞自签证书错误，浏览器自动升级 HTTPS 后表现为"打不开"。
- GitHub：`https://github.com/minimong424/mika`
- 当前版本：**v1.8.7**（2026-12-03）

## 二、部署与运维

- 服务器：Lighthouse，`ubuntu@124.156.186.37`（密码需小也单独提供）
- 部署目录：`/home/ubuntu/mika`
- systemd 服务：`mika.service`（开机自启）
- 端口：80(HTTP) + 443(HTTPS)，3000 已废弃
- 部署流程：备份线上 index.html → sftp 上传 index.html（必要时也传 server.js）→ `sudo systemctl restart mika` → 验证 80/443、mika/api 200、公网域名 200
- 注意：systemd 只设 DATA_DIR，不要设 HTTP_PORT/HTTPS_PORT（曾因残留 3000 出错）；node 需要 `setcap cap_net_bind_service=+ep /usr/bin/node` 才能绑 80/443
- HTTPS 证书：正规 LE 证书在 `cert/letsencrypt/{cert,key}.pem`（CN=t-mk.com）；自签兜底在 `cert/{cert,key}.pem`

## 三、账号（本地预览 / 线上）

- 本地预览：`http://localhost:8080/mika`，数据目录 `_prevdata/`
- 线上测试账号：`minimong` / `19930402`（线上和本地是两套独立数据，改密码要分清环境）
- 注意：本地预览库和线上库是两套数据，别混淆

## 四、硬性约定（必须遵守）

1. **版本历史**：`index.html` 里 `VERSION_HISTORY` 数组（倒序，最新在前），结构 `{v:'x.y.z', d:'YYYY-MM-DD', items:[...]}`。每次改功能必须在最前面追加一条并升版本（大改+小版本，小修+补丁）。
2. **先出稿 → 给他看 → 问意见 → 按意见改**。不要闷头连续精修多版再交付。主观视觉改动尤其要先做小样确认。
3. **"给他看"= 打开可实际操作的页面**（用 preview_url 打开 `http://localhost:8080/mika`），不是给静态截图。用户明确拒绝"给截图让我怎么测试"。
4. **给用户看过的截图文件不要删**（预览面板一直指着它，删了就白屏）。
5. **改外观绝不能破坏功能**：不要引入全局 `cursor:none` 或全屏覆盖层。流星光标方案因此被彻底否定并回退。

## 五、用户审美与协作偏好

- 用户：小也，西安，品推/企宣部。
- 审美：简约大气；拒绝"夜色感"，主视觉要亮堂有日光氛围；太阳不能像月亮。
- 参考图要先逐张解析规则、复述确认再动手，不要自由发挥。
- 沟通快、少客套、直接给可执行方案。
- 频繁失败或被误解时会激烈表达不满——此时别辩解，承认问题、给出明确下一步。

## 六、当前功能状态（v1.8.7）

- **状态逻辑**：区分"是否在线"（心跳维持，15 秒无心跳判离线）与"状态偏好"（持久化，下次上线恢复）。未登录显示离线灰点；改状态实时同步；隐身对好友显示离线、自己看自己真实状态；UI 保留系统光标以便点击。
- **星球连线**：60% 透明度，流光从对方/我随机方向、1~10 秒随机间隔、前粗后细、长度占线段 30%。好友星转出视口时连线目标裁剪到屏幕边缘，避免消失。
- **聊天框**：右下角可拖拽缩放（最小 260×240），尺寸保留；设置框右上角 ✕ 关闭。
- **形状**：11 种原版平面形状（三角形/奶酪/花朵/铆钉等保留各自轮廓）。**软 3D 黏土星球方案已被用户否定并回退，不要再拿出来。**
- **鼠标光标**：原生光标（流星光标方案已被否定并彻底回退，**不要再引入**）。

## 七、关键坑

- `draw()` 在变量声明前引用会 TDZ 全黑：starOwners/profiles/statuses 等需在 stars 定义区（draw 之前）声明。
- CSS 后代选择器优先级会覆盖状态色：状态点颜色不要在容器里写死 background。
- `backdrop-filter` 会创建包含块，让内部 `position:fixed` 相对父元素而非视口——浮层要放在 body 顶层。
- 预览面板可能缓存旧页面：看到不符预期时先确认版本，用带时间戳 URL（`?v=xxx`）绕过缓存或 Ctrl+F5。
- agent-browser 默认会话锁冲突时用 `--session <name>` 开新会话。

## 八、换设备继续项目的步骤

1. 家里电脑装 WorkBuddy，登录**同一个账号**（云端历史对话检索跟着账号走，能搜到咱们之前的对话）。
2. `git clone https://github.com/minimong424/mika`
3. 新开会话，第一句话把这份 `PROJECT_CONTEXT.md` 的路径告诉我，让我先读。
4. 需要服务器操作时，把 SSH 密码给我（我不会写进仓库）。
5. 本地预览：在工作区起 `node server.js`（或用 `DATA_DIR=_prevdata HTTP_PORT=8080 node server.js` 跑预览库）。
