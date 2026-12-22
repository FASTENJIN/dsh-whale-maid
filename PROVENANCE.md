# 参考项目与实现边界

侧边小组件参考 [MeteorNOX/DeepSeek-Balance-Whale-Widget](https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget)，npm 包 `dsh-whale-widget`，本机已安装版本 0.4.2。

2026-10-22 通过 GitHub 插件读取仓库默认分支的 `package.json` 和 `lib/accounting.mjs`，并对照本机已安装的宿主接口与客户端源码实现兼容。

- `package.json` 的 GitHub blob：`02a884ff630ed90607d64d5fe25c86b6232da10f`。
- `lib/accounting.mjs` 的 GitHub blob：`933c0de38e1e921a0810ea055dce66782ff717b3`。

本插件独立实现小组件界面和互动，通过原项目的同源 `/dsh-whale/balance.json`、`/dsh-whale/usage-records.json`、`/dsh-whale/last-turn.json` 获取结果。没有重新实现余额差额记账、金额核对或价格估算，不复制或迁移原账本，不读取 API key。

保留原项目对“余额观测”“本机 token 估算”“部分时段”的区分，未知数据展示为 `—`。近七天汇总按服务返回币种显示，图中不会将不同币种相加。最近一轮金额沿用原项目 CNY 估算口径，不表示提供商账单最终结算。

本插件未拷贝上游源文件或音频素材。上游作者为 MeteorNOX，项目采用 MIT 许可；原项目的代码、图片及其它素材许可仍以其仓库声明为准。

鲸鱼娘插画来源另见 `assets/ARTWORK.md`。`scripts/preview-data.js` 只用于明确启用 `?demo=1` 的静态预览，不被插件运行时加载。演示截图带“演示数据”标记。
