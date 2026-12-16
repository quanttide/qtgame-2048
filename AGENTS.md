# AI 协作约定

## 形态约束

- 整局游戏只放在 `src/index.html` 一个文件里，CSS 与 JS 内联，零外部依赖、无构建步骤。要拆文件先问，别自行引入打包器。
- 发布即 `push main`，不要再加手动触发的 workflow。
- TapTap 走 H5 小游戏通道：`scripts/pack-taptap.mjs` 把 `src/index.html` 搬进 `qtgame-2048/` 打 zip（根下只能有一个文件夹），`scripts/intro.mjs` 出上架素材；两个脚本共用 `playwright-core`，只在开发期用，不进游戏运行时。
- 商店名归用户：定稿后改 `scripts/intro.mjs` 顶部的 `BRAND` 重出宣传图；创建应用、上传包体与提审都要用户点头，agent 不自行上架。

## 动手前

- 改一个文件能解决的事直接做；要动目录结构或改文件名先问（命名归用户）。
- 改动前先看 `git status` 与 `git diff`，提交只带本次相关路径。
- 对局规则改动（4×4、2 与 4 出现比例、合成计分、2048 胜利）等于改玩法，动之前先说清改的是什么。

## 交付前

- 浏览器实测三条：键盘走一步、滑动走一步、刷新后最高分还在。
- 界面一改，`docs/intro/` 的截图与录屏就作废：先定稿再 `npm run intro` 重出，然后才提审；`npm run intro:check` 核规格。
- 控制台不许有报错；同步更新 `CHANGELOG.md`。
