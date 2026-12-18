<div align="center">

# AI Image Studio

**面向新一代前沿生图模型的 SillyTavern 剧情插画、改图与识图扩展**

简体中文 · [English](README.md)

[核心特色](#核心特色) · [效果展示](#效果展示) · [安装](#安装) · [快速开始](#快速开始) · [服务商](#服务商)

</div>

## 核心特色

- **告别传统生图工作流**：摒弃繁琐的 tag 拼接、权重调参和本地节点，原生面向 **Seedream、GPT Image、Nano Banana、Kling、Grok** 等新一代语义生图与改图模型打造。
- **两步极简出图，也保留自由发挥**：自动识别当前剧情、角色卡、世界书与 MVU 状态。最简单只需点 **「AI 构思」→「确认生图」** 就能得到符合剧情和人设的插画；也可以补几句想法让 AI 补全画面、修改完整提示词，或切到自定义模式自由创作。
- **高一致性复刻剧情**：自动剥离思考块、状态栏和末尾行动选项，锚定本层最后一个可见瞬间；配合**逐人绑定参考图**、**第一人称视角**与**「锁定身材」**，单人取景也能保留互动反应，不退回生硬摆拍。
- **剧情预演 · 原图改图 · 独立识图**：支持挑一条行动**预演后续画面（不发送回复）**；点选已有图片即可用自然语言**局部改图或重绘**；自带不混聊天历史的**独立识图**与**删前跨存档防误删图库**。

> [!NOTE]
> 界面与提示词语言自动跟随 SillyTavern（中文环境使用简体中文，其余使用英文），切换后刷新生效。与酒馆原生生图、识图及命令互不冲突。

## 效果展示

> 暮色降临，守塔人玛拉走到码头尽头。一只黄铜燕子在她的手套上收拢翅膀。海的那一头，最后一座灯塔熄灭了。

<p align="center">
  <img src="docs/demo/demo.webp" alt="深青色海浪前，黄雨衣守塔人举起风灯，黄铜燕子从手心飞起" height="440">&nbsp;&nbsp;&nbsp;<img src="docs/demo/edited.webp" alt="守塔人、风灯和燕子仍在原处，天空出现极光和雪花" height="440">
</p>
<p align="center">
  <sub>左：剧情推进预演（不发送回复） · 右：点选左图直接局部修改背景</sub><br>
  <sub>由 APIMart Seedream 5.0 Flash 生成；右图保留人物、风灯、燕子与构图，仅将暮色换成飘雪极光。</sub>
</p>

<p align="center">
  <img src="docs/demo/zh-next.webp" alt="从当前楼层选择行动，填写画面要求" height="500">&nbsp;&nbsp;&nbsp;<img src="docs/demo/zh-preview.webp" alt="AI 构思后编辑最终提示词" height="500">
</p>
<p align="center">
  <sub>左：选一条行动预演 · 右：核对并编辑完整提示词</sub>
</p>

<p align="center">
  <img src="docs/demo/zh-edit.webp" alt="以当前图片为底图，只输入要改的内容" height="500">&nbsp;&nbsp;&nbsp;<img src="docs/demo/zh-vision.webp" alt="用独立的识图模型提问和编辑结果" height="500">
</p>
<p align="center">
  <sub>左：点选原图自然语言改图 · 右：独立识图分析光线和配色（移动端演示，使用 DeepSeek Flash）</sub>
</p>

## 功能细节

- **四种绘图模式**：支持**当前剧情**、**剧情推进**（仅预演，不发送回复）、**人物设定**与**自定义**。AI 构思沿用当前聊天补全模型，不改动聊天连接；提交前可查看构思依据，景别不符或涉及画外人物时界面会主动提醒核对。
- **参考图与身材锁定**：可指定出镜名单并逐人绑定参考图（角色封面、专属图、图库或本地上传）。开启「锁定身材」会保留原卡体型用词，并支持在预览中仅针对本次绘图临时调整（面部特写自动跳过）。
- **原图修改与重绘**：点选已有图片即可继续编辑。修改模式仅润色本次改动要求，重绘模式直接打开原提示词；两者均以原图为底图，新图另存不覆盖。
- **独立识图**：从图库或本地选图后预览并编辑问题，仅发送图片与问题，不附带聊天历史。
- **图库与防误删**：「我的图库」默认展示当前角色，可切换其他角色或全部，大图支持左右滑动、`‹` / `›` 或方向键跨页浏览。聊天中删图默认同步删除图库原图，执行前自动检查可见存档，跳过被其他对话或分支共用的图片。

## 安装

### 通过扩展面板安装

1. 打开 SillyTavern 的 **扩展 → 安装扩展**。
2. 粘贴本仓库的 Git 地址并安装。
3. 安装完成后刷新页面。

### 手动安装

将解压后的 `ST-AI-Image-Studio` 目录放入当前酒馆账户的 `extensions/` 下，确保第一层包含 `manifest.json`，刷新页面即可。请勿与扩展面板重复安装。

- 已在官方 **SillyTavern 1.19.1** 上测试，无需服务端插件或额外依赖。

## 快速开始

1. 点击输入框旁的画笔图标，或从 **扩展 → AI增强生图** 打开面板（画笔图标可在扩展设置中隐藏）。
2. 展开「模型与默认参数」，选择生图和识图的服务商与模型，并保存对应的 API Key（默认：APIMart Seedream 5.5 / DeepSeek Flash）。
3. 进入「智能绘图」，选择绘图模式，按需指定人物并绑定参考图。
4. 点击 **AI 构思** 或直接进入预览编辑完整提示词，确认后提交生图。
5. 需要分析画面或反推提示词时，切换到「识图」选图、编辑问题并发送。

## 服务商

| 类型 | 支持范围 | 接口说明 |
| :--- | :--- | :--- |
| **APIMart** | Seedream 5.5、Seedream 5.0 Flash、GPT Image 2、GPT Image 2.6 Sunburst / Flare、Nano Banana 2、Gemini Nano Banana 3、Kling V4 Image、MiniMax H3 Image、Grok Imagine 2.0 Ext | 内置预设 |
| **OpenAI / 自定义生图** | OpenAI 及兼容 Images API 的服务 | 返回 `data[0].b64_json`（JPEG/PNG），带图需支持 `/images/edits` multipart |
| **自定义识图** | 兼容 OpenAI Chat Completions 的视觉模型 | 需支持 `/chat/completions` 图片输入 |

自定义接口填写 HTTPS 根地址即可，例如 `https://example.com/v1`。

## 说明

- **密钥存储**：扩展密钥以明文保存在 `user/files/ais-api-keys-v1.bin`，建议使用限额密钥。内置服务商的生图与识图共用密钥，自定义接口按用途和根地址区分；DeepSeek、OpenAI、OpenRouter 识图留空时回退使用酒馆原生密钥。
- **请求与临时上传**：AI 构思仅发送文本，确认生图时才发送参考图；GPT Image 2.6 自动质量可能按最高档预扣。使用 Kling V4 Image 或 Grok Imagine 2.0 Ext 带图生成时，经确认后会上传去元数据的图片副本至 APIMart（临时链接有效 3 天）。
- **运行环境**：需通过 HTTPS 或 `localhost` 访问，浏览器需支持 Web Crypto、Canvas 与跨域请求。
- **离线测试**：Node.js 22.15+ 运行 `node tests/isolated.mjs` 与 `node tests/languages.mjs`（使用 Mock 接口，无需真实密钥）。

## 许可证

[AGPL-3.0](LICENSE)
