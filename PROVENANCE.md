# 参考项目与实现边界

侧边小组件参考 [MeteorNOX/DeepSeek-Balance-Whale-Widget](https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget)，npm 包 `dsh-whale-widget`，本机已安装版本 0.4.2。

2026-10-22 通过 GitHub 插件读取仓库默认分支的 `package.json` 和 `lib/accounting.mjs`，并对照本机已安装的宿主接口与客户端源码实现兼容。

- `package.json` 的 GitHub blob：`02a884ff630ed90607d64d5fe25c86b6232da10f`。
- `lib/accounting.mjs` 的 GitHub blob：`933c0de38e1e921a0810ea055dce66782ff717b3`。

0.6.0 起独立实现宿主记账、余额读取和 `/whale-maid/` 接口，不调用原项目运行时。MIT 许可的纯金额/余额观测模块来自本机上游 0.4.2，随包放在 `lib/vendor/accounting.mjs`，完整原许可保留在 `lib/vendor/LICENSE-whale-widget`。借鉴上游公开的 DSH session/event、credentials、deepseekAccount 和 webServer 接入方式。旧账本仅首次读取并导入，新账本独立保存。

保留原项目对“余额观测”“本机 token 估算”“部分时段”的区分，未知数据展示为 `—`。近七天汇总按服务返回币种显示，图中不会将不同币种相加。最近一轮金额沿用原项目 CNY 估算口径，不表示提供商账单最终结算。

除上述 MIT 纯计算模块外，不拷贝上游宿主大脚本、界面或音频素材。上游作者为 MeteorNOX。定价来源：https://api-docs.deepseek.com/zh-cn/quick_start/pricing/ ，核对日期 2026-10-26。节假日调休通过配置覆盖工作日估算。

`assets/whale-idle-atlas.png`：2026-10-26 使用图像生成工具，参考项目已有鲸鱼娘插画制作的六姿势透明图集；不替换原插画。姿势依次为趴着看你、趴睡、托腮、伸懒腰、抱鲸鱼、招手。未添加音频。

鲸鱼娘插画来源另见 `assets/ARTWORK.md`。`scripts/preview-data.js` 只用于明确启用 `?demo=1` 的静态预览，不被插件运行时加载。演示截图带“演示数据”标记。
