<div align="center">

# AI Image Studio

**面向新一代前沿生图模型的 SillyTavern 剧情插画、改图与识图扩展**

简体中文 · [English](README.md)

[核心特色](#核心特色) · [效果展示](#效果展示) · [安装](#安装) · [快速开始](#快速开始) · [服务商](#服务商)

</div>

<p align="center">
  <img src="docs/demo/demo.webp" alt="角色卡封面与当前剧情插画对比" width="100%">
</p>
<p align="center">
  <sub>左：角色卡封面 · 右：根据当前楼层剧情生成的第一人称插画</sub>
</p>

## 核心特色

- **告别传统生图工作流**：摒弃繁琐的 tag 拼接、权重调参和本地节点，原生面向 **Seedream、GPT Image、Nano Banana、Kling、Grok** 等新一代语义生图与改图模型打造。
- **两步极简出图，也保留自由发挥**：自动识别当前剧情、角色卡、世界书与 MVU 状态。最简单只需点 **「AI 构思」→「确认生图」** 就能得到符合剧情和人设的插画；也可以补几句想法让 AI 补全画面、修改完整提示词，或切到自定义模式自由创作。
- **高一致性复刻剧情**：自动剥离思考块、状态栏和末尾行动选项，锚定本层最后一个可见瞬间；配合**逐人绑定参考图**、**第一人称视角**与**「锁定身材」**，单人取景也能保留互动反应，不退回生硬摆拍。
- **剧情预演 · 原图改图 · 独立识图**：支持挑一条行动**预演后续画面（不发送回复）**；点选已有图片即可用自然语言**局部改图或重绘**；自带不混聊天历史的**独立识图**与**删前跨存档防误删图库**。

> [!NOTE]
> 界面与提示词语言自动跟随 SillyTavern（中文环境使用简体中文，其余使用英文），切换后刷新生效。与酒馆原生生图、识图及命令互不冲突。

## 效果展示

### 剧情推进预演

基于同一段聊天，分别选择两个不同行动生成的预演画面（A：接过车票上车 / B：跑向海边）。预演不会发送回复，也不会改动聊天记录。

<p align="center">
  <img src="docs/demo/branches.webp" alt="两种不同行动方向的剧情预演效果对比" width="100%">
</p>

### 多人逐人绑定参考图

在「出场人物」里分别绑定 **图 1 → 澪**、**图 2 → 凛**，由两张参考图各自锁定长相，当前楼层剧情决定两人的动作和互动。

<p align="center">
  <img src="docs/demo/cast.webp" alt="双人参考图绑定及合照生成效果" width="100%">
</p>

### 点选原图局部改图

点选已有插画进入「修改画面」，直接输入想改的内容（例如“改成粉色晚霞，海上绽放烟花，保留人物、电车和构图”），新图另存，不覆盖原图。

<p align="center">
  <img src="docs/demo/edited.webp" alt="原图与局部修改背景后的对比效果" width="100%">
</p>

<details>
<summary><strong>展开查看手机操作界面</strong> · 当前剧情、分支预演、逐人绑定、改图、图库与识图</summary>

<br>

<p align="center">
  <img src="docs/demo/zh-preview.webp" alt="预览和编辑当前剧情的绘图提示词" height="460">&nbsp;&nbsp;&nbsp;<img src="docs/demo/zh-next.webp" alt="选择行动进行剧情预演" height="460">
</p>
<p align="center">
  <sub>左：核对完整提示词 · 右：预演一条行动</sub>
</p>

<p align="center">
  <img src="docs/demo/zh-cast.webp" alt="逐人绑定参考图界面" height="460">&nbsp;&nbsp;&nbsp;<img src="docs/demo/zh-edit.webp" alt="点选原图输入修改要求" height="460">
</p>
<p align="center">
  <sub>左：逐人绑定参考图 · 右：点选原图修改</sub>
</p>

<p align="center">
  <img src="docs/demo/zh-gallery.webp" alt="角色图库浏览界面" height="460">&nbsp;&nbsp;&nbsp;<img src="docs/demo/zh-vision.webp" alt="独立识图分析结果" height="460">
</p>
<p align="center">
  <sub>左：浏览角色图库 · 右：独立识图分析</sub>
</p>

</details>

<p align="center">
  <sub>演示使用模型：APIMart GPT Image 2.6 Sunburst（生图/改图）· DeepSeek Flash（构思/识图）。</sub>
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
2. 展开「模型与默认参数」，选择生图和识图的服务商与模型，按需保存 API Key（默认：APIMart Seedream 5.5 / DeepSeek Flash）。使用自己电脑的显卡请看[本地生图](#本地生图)。
3. 进入「智能绘图」，选择绘图模式，按需指定人物并绑定参考图。
4. 点击 **AI 构思** 或直接进入预览编辑完整提示词，确认后提交生图。
5. 需要分析画面或反推提示词时，切换到「识图」选图、编辑问题并发送。

## 服务商

| 类型 | 支持范围 | 接口说明 |
| :--- | :--- | :--- |
| **APIMart** | Seedream 5.5、Seedream 5.0 Flash、GPT Image 2、GPT Image 2.6 Sunburst / Flare、Nano Banana 2、Gemini Nano Banana 3、Kling V4 Image、MiniMax H3 Image、Grok Imagine 2.0 Ext | 内置预设 |
| **OpenRouter** | Seedream 5.5、Seedream 5.0 Flash、GPT Image 2、GPT Image 2.6 Sunburst / Flare、Nano Banana 2（Preview）、Gemini Nano Banana 3、MiniMax H3 Image | 生图和改图使用 [Images API](https://openrouter.ai/docs/guides/overview/multimodal/image-generation)，直接附带参考图 |
| **OpenAI / 自定义生图** | OpenAI 及兼容 Images API 的服务 | 返回 `data[0].b64_json`（JPEG/PNG），带图需支持 `/images/edits` multipart |
| **本地 · ComfyUI** | 标准 SD / SDXL 检查点 | 内置文生图、图生图工作流，可导入兼容的 API JSON |
| **本地 · SD WebUI / Forge** | 当前模型或指定检查点 | Automatic1111 API：`txt2img` 和 `img2img` |
| **本地 · OpenAI 兼容** | 自托管 Images API | 返回 `b64_json`，带图需支持 `/images/edits` multipart |
| **自定义识图** | 兼容 OpenAI Chat Completions 的视觉模型 | 需支持 `/chat/completions` 图片输入 |

**OpenRouter（v1.0.1）**：在「模型与默认参数」的生图服务商中选择 OpenRouter，保存扩展密钥。已在本扩展保存过 OpenRouter 识图密钥的可直接共用，只有酒馆原生聊天密钥则不能生图。GPT Image 选择画质（默认中画质），其他型号选择分辨率。参考图在确认时随请求发送，最多 10 张。仅列出与原有型号对应的 8 个选项。需要 Grok Imagine 2.0 Ext 或 Kling V4 Image 请手动选择 APIMart，扩展不会自动切换服务商。

云端自定义接口填写 HTTPS 根地址即可，例如 `https://example.com/v1`。

### 本地生图

**v1.1.0 新增。** 请先自行启动生图服务。扩展从**打开酒馆的浏览器**直连，不经过酒馆服务器，不安装模型、不启动服务、不开端口。

1. 在「模型与默认参数 → 生图」选择带「本地」的服务商，填写接口根地址，不要拼接具体生图路径：
   - **ComfyUI**：`http://127.0.0.1:8188`。选择能由标准 `CheckpointLoaderSimple` 加载的检查点。
   - **SD WebUI / Forge**：`http://127.0.0.1:7860`。启动时启用 `--api`。可沿用当前模型，也可请求临时切换并在生成后恢复；多人共用的服务建议沿用当前模型。
   - **OpenAI 兼容**：如 `http://127.0.0.1:8080/v1`。服务必须支持 **Images API**，只支持聊天补全的接口不能生图。
2. 没开鉴权可留空。需要鉴权时保存 Bearer 密钥；WebUI 也可以填写 `用户名:密码` 使用 Basic 鉴权。密钥按接口类型和根地址隔离，跨设备建议使用 HTTPS。
3. 点击「测试连接」「刷新模型」，只读取指定接口，不会提交生图。选择模型或手填完整名称。列出的模型不一定能生图；兼容接口没有 `/models` 时可直接手填 ID。
4. 进入「智能绘图」，取消所有参考图（包括角色卡封面）即为文生图；也可选择多张图片，在预览中核对图号和用途。ComfyUI 和 WebUI 可调尺寸、步数、CFG 和重绘幅度，重绘幅度仅影响底图。参考图用于引导生成，不保证锁脸或精确修改。**AI 构思、优化仍调用当前聊天模型，可能产生费用。**

**多图参考**（含底图合计最多 10 张）：

- **ComfyUI**：内置文生图和单图工作流，多图需导入对应张数的工作流。可先下载[双图 IPAdapter 模板](docs/workflows/dual-ipadapter.json)的原始 JSON，在扩展中点「导入工作流」。绘图电脑需已安装兼容的 [ComfyUI_IPAdapter_plus](https://github.com/cubiq/ComfyUI_IPAdapter_plus) 节点、STANDARD 适配器权重和 CLIP Vision。图 1 作底图，图 2 引导外观。扩展不附带模型文件。
- **SD WebUI / Forge**：点「读取 ControlNet」，为每张附加图「添加控制单元」，分别选择控制模型、预处理器和权重。例如图 1 作底图，图 2 控制姿势，图 3 控制深度。按顺序使用所需单元，最多 9 个，实际以服务端上限为准。需要兼容的 ControlNet 扩展和模型、预处理器查询接口。无法核实配置则不发送图片。
- **本地 OpenAI 兼容**：单图通过 `image` 字段提交，多图通过 `image[]` 按图号依次提交。请先确认模型和接口的张数限制，失败不会自动退回单图。

修改画面时，如需保留点选的原图作为底图，请在手动选图后勾选同时提交原图。预览会显示绑定关系。ComfyUI 和 WebUI 会把排在末尾的原图送到底图位置，其他参考图顺序不变。OpenAI 兼容接口始终按显示图号发送。

<details>
<summary>手机连接、跨域设置和 ComfyUI 工作流导入</summary>

`127.0.0.1` 始终指浏览器所在设备。用手机打开酒馆时，请填写手机能访问的绘图电脑内网地址或可信 HTTPS 地址。HTTP 支持回环地址、私有 IPv4 和 Tailscale 网段 IP。浏览器可能拦截 HTTPS 页面访问 HTTP 服务，或要求授权本地网络。不要把无鉴权的生图端口直接暴露到公网。

跨域时，在生图服务中仅允许酒馆页面的实际来源（协议、主机和端口）。例如在同一台电脑通过 `http://127.0.0.1:8000` 打开酒馆，ComfyUI 可使用 `--enable-cors-header http://127.0.0.1:8000`，支持相应选项的 WebUI 可使用 `--api --cors-allow-origins http://127.0.0.1:8000`。请换成你自己的酒馆地址。参数加在**生图服务**上，不是酒馆上。GET 测试成功不代表服务也允许跨域 POST。

**ComfyUI**：默认不用导入。如需自定义，在 ComfyUI 通过「文件 → 导出（API）」保存可信 JSON（≤128 KiB），不是画布 JSON。按输入图数量（0–10）分别保存一套，张数必须匹配。每个实际接入的 `LoadImage` 只计一次。连接 `VAEEncode` 的底图优先，其他输入按节点数字 ID 升序排列，可在预览中核对。修改与带图重绘必须有底图节点。支持单检查点、正负各一个 `CLIPTextEncode`、单 `KSampler`、`VAEDecode`、单 `SaveImage` 或 `PreviewImage`；文生图使用 `EmptyLatentImage`，图生图使用 `LoadImage → [ImageScale] → VAEEncode`。还支持 `LoraLoader`、`CLIPSetLastLayer`、`ControlNetLoader` 搭配串联的 `ControlNetApplyAdvanced`（可选 `Canny`），以及 `IPAdapterUnifiedLoader` 搭配 `IPAdapter` / `IPAdapterAdvanced`（不支持蒙版、负面图和独立视觉输入）。拒绝未接入节点、任意自定义节点和多阶段工作流。保留负面提示词、采样器、调度器及支持的 LoRA；扩展填入最终正面提示词、模型、尺寸、步数、CFG、重绘幅度、随机种子、单张批次和文件名。「恢复内置」会清空全部导入并恢复内置的两套工作流。参考图会保留在 ComfyUI 的 `input` 目录，服务自身的成图和历史记录与酒馆图库分开管理。

</details>

## 说明

- **密钥存储**：扩展密钥以明文保存在 `user/files/ais-api-keys-v1.bin`，建议使用限额密钥。内置服务商的生图与识图共用密钥，自定义接口按用途和根地址区分；DeepSeek、OpenAI、OpenRouter 识图留空时回退使用酒馆原生密钥。
- **请求与临时上传**：AI 构思仅发送文本，确认生图时才发送参考图；APIMart 的 GPT Image 2.6 自动质量可能按最高档预扣。使用 Kling V4 Image 或 Grok Imagine 2.0 Ext 带图生成时，经确认后会上传去元数据的图片副本至 APIMart（临时链接有效 3 天）。
- **运行环境**：需通过 HTTPS 或 `localhost` 访问，浏览器需支持 Web Crypto、Canvas 与跨域请求。
- **离线测试**：Node.js 22.15+ 运行 `node tests/isolated.mjs`、`node tests/local.mjs` 与 `node tests/languages.mjs`（使用 Mock 接口，无需真实密钥）。

## 许可证

[AGPL-3.0](LICENSE)