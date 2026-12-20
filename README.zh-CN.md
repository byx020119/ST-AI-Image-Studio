<div align="center">

# AI Image Studio

**面向前沿云端与本地生图模型的 SillyTavern 剧情插画、改图与识图扩展**

简体中文 · [English](README.md)

[核心特色](#核心特色) · [效果展示](#效果展示) · [安装](#安装) · [快速开始](#快速开始) · [服务商](#服务商) · [本地生图](#本地生图)

</div>

<p align="center">
  <img src="docs/demo/demo.webp" alt="角色卡封面与当前剧情插画对比" width="100%">
</p>
<p align="center">
  <sub>左：角色卡封面 · 右：根据当前楼层剧情生成的第一人称插画</sub>
</p>

## 核心特色

- **云端前沿模型 + 本地生图全覆盖**：原生面向 **Seedream、GPT Image、Nano Banana、Kling、Grok** 等新一代语义生图与改图模型，告别繁琐的 tag 拼接与权重调参；同时支持直连本地 **ComfyUI、SD WebUI / Forge** 及 OpenAI 兼容生图服务。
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
- **锁定服饰**：「更多设置 → 人物与参考图设置」中勾选后，构思和最终提示词按对应图号保留服饰，不再默认跟随剧情换装。多人请先逐人绑定。文字 AI 看不到图片，可以手填细节，或点「识别服饰」→ 核对图片和问题 → 确认识图 → 编辑并采用描述。只勾选不会调用识图。每次识别一张，使用单独配置的识图模型，可能计费。
- **固定提示词预设**：在「智能绘图」或「修改画面」展开「固定提示词」，可将身材、服装、画风等分别命名保存到当前账户。依次选用多个预设，也能加一段临时手写内容。点名称编辑，点 × 只取消本次选用，不删除预设。每次新绘图默认不选。
  - **默认原样追加**：按选用顺序在预览末尾追加，不发给文字 AI。修改画面也可只填固定提示词，直接预览。
  - **联动 AI 提炼**：勾选后点击「AI 构思」或「AI 优化要求」，所选内容与临时手写文字一起交给当前聊天模型融入正文，可能计费，不再单独追加。预设名称和未选内容不发送。AI 可能改写或遗漏细节，请核对成稿。两种模式下最终提示词都可全文编辑，确认时不会补回删掉的内容。
- **原图修改与重绘**：点选已有图片即可继续编辑。修改模式仅润色本次改动要求及主动联动的提示词，重绘模式直接打开原提示词；两者均以原图为底图，新图另存不覆盖。
- **独立识图**：从图库或本地选图后预览并编辑问题，仅发送图片与问题，不附带聊天历史。
- **图库与防误删**：「我的图库」默认展示当前角色，可切换其他角色或全部，大图支持左右滑动、`‹` / `›` 或方向键跨页浏览。聊天中删图默认同步删除图库原图，执行前自动检查可见存档，跳过被其他对话或分支共用的图片。
- **删除图库**：角色卡删除后，仍可在「我的图库」选择对应文件夹，点「删除图库」并核对名称和总数。会永久清理该文件夹所有页中未被引用的 JPG、PNG、WebP 原图，包括其他工具保存的图片。不删除聊天，不提供「全部图片」一键清空。核对会读取原图、可见存档及同名或已映射的遗留聊天；标准酒馆无法保证发现所有孤立存档，请先备份，操作时避免在其他设备修改。空图库会从扩展列表移除，磁盘空目录保留，重新存图后自动显示。

## 安装

### 通过扩展面板安装

1. 打开 SillyTavern 的 **扩展 → 安装扩展**。
2. 粘贴以下 Git 地址并安装：

```text
https://github.com/byx020119/ST-AI-Image-Studio.git
```

3. 安装完成后刷新页面。

### 手动安装

将解压后的 `ST-AI-Image-Studio` 目录放入当前酒馆账户的 `extensions/` 下，确保路径为 `extensions/ST-AI-Image-Studio/manifest.json`，刷新页面即可。请勿与扩展面板重复安装。

- 已在官方 **SillyTavern 1.19.1** 上测试，无需服务端插件或额外依赖。

## 快速开始

1. 点击输入框旁的画笔图标，或从 **扩展 → AI增强生图** 打开面板（画笔图标可在扩展设置中隐藏）。
2. 展开「模型与默认参数」，选择云端或本地生图服务商与模型；使用云端服务时保存对应 API Key（默认：APIMart Seedream 5.5 / DeepSeek Flash）。
3. 进入「智能绘图」，选择绘图模式，按需指定人物并绑定参考图。
4. 点击 **AI 构思** 或直接进入预览编辑完整提示词，确认后提交生图。
5. 需要分析画面或反推提示词时，切换到「识图」选图、编辑问题并发送。

## 服务商

| 类型 | 支持范围 | 接口说明 |
| :--- | :--- | :--- |
| **APIMart** | Seedream 5.5、Seedream 5.0 Flash、GPT Image 2、GPT Image 2.6 Sunburst / Flare、Nano Banana 2、Gemini Nano Banana 3、Kling V4 Image、MiniMax H3 Image、Grok Imagine 2.0 Ext | 内置预设 |
| **OpenRouter** | Seedream 5.5、Seedream 5.0 Flash、GPT Image 2、GPT Image 2.6 Sunburst / Flare、Nano Banana 2（Preview）、Gemini Nano Banana 3、MiniMax H3 Image | 生图和改图使用 [Images API](https://openrouter.ai/docs/guides/overview/multimodal/image-generation)，直接附带参考图 |
| **OpenAI / 自定义生图** | OpenAI 及兼容 Images API 的云端或本地服务 | 返回 `data[0].b64_json`（JPEG/PNG），带图需支持 `/images/edits` multipart |
| **自定义识图** | 兼容 OpenAI Chat Completions 的视觉模型 | 需支持 `/chat/completions` 图片输入 |

**OpenRouter（v1.0.1）**：在「模型与默认参数」的生图服务商中选择 OpenRouter，保存扩展密钥。已在本扩展保存过 OpenRouter 识图密钥的可直接共用，只有酒馆原生聊天密钥则不能生图。GPT Image 选择画质（默认中画质），其他型号选择分辨率。参考图在确认时随请求发送，最多 10 张。仅列出与原有型号对应的 8 个选项；需要 Grok Imagine 2.0 Ext 或 Kling V4 Image 请手动选择 APIMart，扩展不会自动切换服务商。

自定义云端接口填写 HTTPS 根地址即可，例如 `https://example.com/v1`。

## 本地生图

先启动本地生图服务，再到「模型与默认参数 → 生图」选择对应的本地服务商并填入地址：

| 服务 | 本机地址示例 | 配置说明 |
| :--- | :--- | :--- |
| **ComfyUI** | `http://127.0.0.1:8188` | 选定 SD 或 SDXL 模型后，文生图和单图参考可直接使用内置工作流 |
| **SD WebUI / Forge** | `http://127.0.0.1:7860` | 启动时需加 `--api`，可直接沿用当前已加载模型 |
| **OpenAI 兼容** | `http://127.0.0.1:8080/v1` | 需支持 Images API，改图还需支持 `/images/edits` |

填好地址后点击 **「测试连接」→「刷新模型」** 选择模型（或手动输入模型名）。仅需纯文生图时，记得取消勾选所有参考图（含角色卡封面）。

<details>
<summary><strong>手机局域网连接与跨域（CORS）设置</strong></summary>

<br>

扩展由浏览器直接请求生图服务。若在手机端访问酒馆，请将 `127.0.0.1` 替换为运行生图服务的电脑局域网 IP（请勿将未设鉴权的本地服务直接暴露至公网）。

如浏览器报跨域（CORS）错误，请在本地服务的启动参数中放行酒馆页面的完整来源地址（含协议和端口）。例如酒馆地址为 `http://127.0.0.1:8000`：

- **ComfyUI**：添加 `--enable-cors-header http://127.0.0.1:8000`
- **SD WebUI / Forge**：添加 `--api --cors-allow-origins http://127.0.0.1:8000`

> 若通过 HTTPS 访问酒馆，浏览器可能会拦截对 HTTP 本地地址的混合内容请求。

</details>

<details>
<summary><strong>本地模式使用多张参考图</strong></summary>

<br>

含底图最多支持 10 张，实际可用数量取决于模型与后端支持情况，提交前可在预览页核对每张图的用途：

- **ComfyUI**：需导入与参考图数量匹配的 API 工作流。可试用内置的[双图 IPAdapter 模板](docs/workflows/dual-ipadapter.json)（图 1 为底图，图 2 参考外观），需提前安装 [ComfyUI_IPAdapter_plus](https://github.com/cubiq/ComfyUI_IPAdapter_plus)、STANDARD 权重与 CLIP Vision。
- **SD WebUI / Forge**：需安装 ControlNet 插件，点击「读取 ControlNet」后为底图以外的每张参考图各添加一个控制单元。
- **OpenAI 兼容**：按预览顺序提交图片，需确认所用接口支持多图编辑。

</details>

## 说明

- **密钥存储**：扩展密钥以明文保存在 `user/files/ais-api-keys-v1.bin`，请勿分享该文件或账户备份，建议使用限额密钥。内置服务商的生图与识图共用密钥，自定义接口按用途和根地址区分；DeepSeek、OpenAI、OpenRouter 识图留空时回退使用酒馆原生密钥。
- **费用与请求边界**：即使使用本地模型生图，「AI 构思」与提示词优化仍会调用当前聊天模型，按聊天模型计费。AI 构思仅发送文本；识图和生图分别确认后，才会向对应模型发送图片；APIMart 的 GPT Image 2.6 自动质量可能按最高档预扣，使用 Kling V4 Image 或 Grok Imagine 2.0 Ext 带图生成时，经确认后会上传去元数据的图片副本至 APIMart（临时链接有效 3 天）。
- **运行环境**：需通过 HTTPS 或 `localhost` 访问，浏览器需支持 Web Crypto、Canvas 与跨域请求。
- **离线测试**：Node.js 22.15+ 运行 `node tests/isolated.mjs`、`node tests/languages.mjs` 与 `node tests/local.mjs`（使用 Mock 接口，无需真实密钥）。

## 许可证

[AGPL-3.0](LICENSE)
