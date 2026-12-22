# 鲸鱼娘素材说明

- `whale-maid-original.png`：2026-10-21 使用 OpenAI 图像生成工具，以用户上传的蓝发鲸鱼娘截图作为形象参考生成的新插画，透明背景。
- `whale-maid.webp`：同一插画的缩小编码版，通过 `scripts/embed-art.mjs` 内嵌到客户端文件，不产生运行时网络请求。
- 角色特征：蓝发、鲸鳍耳、鲸尾、白色褶边头饰、深蓝与白色女仆裙。为非官方 DeepSeek 鲸鱼娘同人形象。
- 工作区已有的 `avatar.svg` 未修改。

参考检索入口：

- [X 鲸鱼娘检索](https://x.com/search?q=DeepSeek%20%E9%B2%B8%E9%B1%BC%E5%A8%98&src=typed_query)：尝试检索，公开搜索结果不足以核验具体帖文。
- [B站账号名称检索](https://search.bilibili.com/all?keyword=DeepSeek%E9%B2%B8%E9%B1%BC%E5%A8%98%E5%9C%A8%E8%BF%90%E8%90%A5)：搜索结果出现该账号的 Day 0 / Day 1 视频标题；未将视频画面或音频下载纳入插件。
- [社区角色图标仓库](https://github.com/fornarwhal/deepseek-whale-girl-icon)：用于了解同人形象背景，未复制仓库素材。

代码 MIT 许可不等于获得第三方角色、商标、参考原作的许可。本项目未宣称官方关联。

- `plugin-icon.png`：原插画的 160 像素缩小编码版，约 37 KiB，作为宿主插件图标，低于 256 KiB 限制。

- `whale-maid-hd.webp`：1155×1362 原尺寸无损编码版，从 0.4.1 起作为实际角色素材；可见像素与原 PNG 一致。
