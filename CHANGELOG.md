# 变更记录

## 未发布

- TapTap 上架准备：`scripts/pack-taptap.mjs` 打 H5 包（zip 根下唯一游戏文件夹），`scripts/intro.mjs` 出图标、横竖宣传图、四张实机截图与 16.8 秒录屏，素材入库 `docs/intro/`，`npm run intro:check` 核规格；截图与录屏由脚本内的 expectimax 自动玩家驱动，不注入局面
- 站点下线：2048.game.quanttide.com 与 merge.game.quanttide.com 从 CDN 删除、DNS 记录清掉、桶 qtgame-merge-site 删掉；`deploy-site.yml` 一并移除（否则再推 main 会把桶建回来）

## 未发布

### Added

- 站点已上线 2048.game.quanttide.com：CDN 接入（源站仍为 `qtgame-merge-site` 桶）、DNS CNAME、`*.game.quanttide.com` 证书绑定与续期重绑清单均已就位

- 分离自 qtgame-merge：整局 2048 迁入本仓，独立演进
- 初始化仓库：`src/index.html` 一局 2048（4×4，2/4 按 9:1 生成，同数相合、分数累加、合到 2048 提示继续）
- 操作：方向键、WASD、棋盘滑动；撤销只留一步，用来救手滑
- 最高分存 localStorage（键 `qtgame-merge-best`，沿用旧键不丢已有分数），重开不清
- 发布链路：push main → OSS 桶 `qtgame-merge-site` → CDN `2048.game.quanttide.com`，全站 no-cache

### Changed

- 站点域名由 `merge.game.quanttide.com` 迁至 `2048.game.quanttide.com`（原域名继续可用，指向同一桶）
