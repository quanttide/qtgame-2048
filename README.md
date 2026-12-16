# qtgame-2048

2048 单页游戏：四乘四的格子上，两块同数相遇就合，合到 2048。零外部依赖，`src/index.html` 一个文件即整局，浏览器直接打开就能玩。

## 当前状态

| 模块 | 状态 |
|------|------|
| 对局（`src/index.html`） | 可玩：方向键 / WASD / 滑动棋盘，合成与计分、撤销一步、最高分本地保存、合到 2048 提示继续 |
| 站点发布 | 已下线（2048.game.quanttide.com 与 merge.game.quanttide.com 停用，桶 qtgame-merge-site 已删） |
| TapTap | 已建应用：App `1169533`，首版 `V-20261216` 未发布（H5 小游戏通道，包体 `npm run pack:taptap`、素材 `npm run intro`，产物在 `docs/intro/`）；提审被平台发布额度挡住，等窗口释放后重提 |

## 目录结构

```
qtgame-2048/
├── src/index.html              整局游戏（单文件，零外部依赖）
├── scripts/pack-taptap.mjs     打 TapTap H5 包（zip 根下唯一游戏文件夹）
├── scripts/intro.mjs           出上架素材（图标、宣传图、截图、录屏）
├── docs/intro/                 上架素材与规格说明
├── AGENTS.md                   AI 协作约定
└── CHANGELOG.md                变更记录
```

## 本地运行

```bash
python3 -m http.server 8080 --directory src
# 打开 http://127.0.0.1:8080/
```

## 发布

站点已下线，不再有发布链路；直接打开 `src/index.html` 即玩。

TapTap 走 H5 小游戏通道：`npm run pack:taptap` 出包、`npm run intro` 出素材，上架资料与取值见量潮游戏研发图书馆 `data/profile/qtgame-2048/taptap.md`。
