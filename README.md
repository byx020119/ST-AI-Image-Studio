<div align="center">

# AI Image Studio

**Story illustration, image editing, and vision extension for SillyTavern—built for frontier image models**

English · [简体中文](README.zh-CN.md)

[Highlights](#highlights) · [Example](#example) · [Install](#install) · [Quick Start](#quick-start) · [Providers](#providers)

</div>

<p align="center">
  <img src="docs/demo/demo.webp" alt="Character card cover compared with the generated first-person scene illustration" width="100%">
</p>
<p align="center">
  <sub>Left: Character card cover · Right: First-person illustration generated from the current chat scene</sub>
</p>

## Highlights

- **Beyond legacy image workflows**: No tag-stitching, weight syntax, or complex local node graphs—built natively for next-generation semantic models including **Seedream, GPT Image, Nano Banana, Kling, and Grok**.
- **Two-click simplicity, full creative freedom**: Automatically reads the current scene, character cards, lorebooks, and MVU state. Click **AI draft → Confirm** for instant story- and character-faithful illustrations, or add a few words to guide the idea, edit the complete prompt, or draw freely in **Custom** mode.
- **High-consistency story illustration**: Strips thinking blocks, status panels, and trailing action choices to anchor on the latest visible moment. Combines **per-person reference binding**, **first-person framing**, and **Lock build**, preserving off-screen interaction cues rather than falling back to stiff poses.
- **Next-action previews · Natural-language edits · Standalone vision**: Pick an action to **preview what happens next without sending a reply**, select any existing image to **edit or redraw in plain language**, and manage results with **standalone vision** and a **cross-chat safe-delete gallery**.

> [!NOTE]
> The interface and prompt language follow SillyTavern's locale (Simplified Chinese for Chinese locales, English for all others) after a reload. Native generation, captioning, and commands remain unaffected.

## Example

### Next-action preview

Two separate previews generated from the same message using different actions (A: board the train / B: run to the sea). Previews do not send a reply or modify the chat.

<p align="center">
  <img src="docs/demo/branches.webp" alt="Comparison of two next-action branch previews" width="100%">
</p>

### Per-person reference binding

Assign **Reference 1 → Mio** and **Reference 2 → Rin** in **Cast**. Each reference locks its character’s appearance while the current scene drives their actions and interaction.

<p align="center">
  <img src="docs/demo/cast.webp" alt="Two-character reference binding and generated group scene" width="100%">
</p>

### Natural-language image editing

Select an existing image, open **Edit**, and describe only what should change (e.g., pink sunset and fireworks over the sea while keeping the character, train, and framing). The edited result is saved as a new copy.

<p align="center">
  <img src="docs/demo/edited.webp" alt="Original platform illustration compared with the edited sunset version" width="100%">
</p>

<details>
<summary><strong>See the mobile controls</strong> · Scene, Next action, Cast, Edit, Gallery, and Vision</summary>

<br>

<p align="center">
  <img src="docs/demo/en-preview.webp" alt="Reviewing and editing the scene prompt" height="460">&nbsp;&nbsp;&nbsp;<img src="docs/demo/en-next.webp" alt="Selecting an action for a next-action preview" height="460">
</p>
<p align="center">
  <sub>Left: Review the complete prompt · Right: Preview a single action</sub>
</p>

<p align="center">
  <img src="docs/demo/en-cast.webp" alt="Per-character reference binding screen" height="460">&nbsp;&nbsp;&nbsp;<img src="docs/demo/en-edit.webp" alt="Entering an edit instruction on the selected image" height="460">
</p>
<p align="center">
  <sub>Left: Bind each portrait · Right: Edit the selected image</sub>
</p>

<p align="center">
  <img src="docs/demo/en-gallery.webp" alt="Character gallery view" height="460">&nbsp;&nbsp;&nbsp;<img src="docs/demo/en-vision.webp" alt="Standalone vision analysis result" height="460">
</p>
<p align="center">
  <sub>Left: Browse the gallery · Right: Standalone vision analysis</sub>
</p>

</details>

<p align="center">
  <sub>Demo models: APIMart GPT Image 2.6 Sunburst (generation & edits) · DeepSeek Flash (drafting & vision).</sub>
</p>

## Feature Details

- **Four generation modes**: **Scene**, **Next action** (preview only, without sending a reply), **Portrait**, and **Custom**. AI drafting uses your active chat completion model without changing your chat connection, lets you inspect the drafting plan before submitting, and flags framing mismatches or uncast mentioned characters.
- **References and Lock build**: Select cast members and bind references per person (character cover, saved character reference, gallery, or local upload). **Lock build** keeps the card's original body wording and allows per-image adjustments in the preview (skipped automatically on face close-ups).
- **Edit and redraw**: Select any existing image to keep iterating. **Edit** refines only the new instruction while **Redraw** reopens the original prompt; both use the selected image as the base and save a new copy without overwriting.
- **Standalone vision**: Pick a gallery or local image, edit the question, and send only the image and question—no chat history attached.
- **Gallery and safe deletion**: **My gallery** opens on the current character and switches to other folders or all images, with swipe left/right, `‹` / `›`, and arrow-key navigation across pages. Deleting from chat removes the gallery original by default after checking visible saved chats to skip shared images.

## Install

### Via Extension Manager

1. Open **Extensions → Install extension** in SillyTavern.
2. Paste this repository's Git URL and install.
3. Reload SillyTavern.

### Manual Install

Place the extracted `ST-AI-Image-Studio` folder inside your account's `extensions/` directory with `manifest.json` directly at the top level, then reload. Do not install with both methods.

- Tested on **SillyTavern 1.19.1**; no server plugin or extra dependencies required.

## Quick Start

1. Click the brush icon next to the chat input, or open **Extensions → AI Image Studio** (the brush can be hidden in settings).
2. Expand **Models & defaults**, select your image and vision providers/models, and save your API keys if required (defaults: APIMart Seedream 5.5 / DeepSeek Flash). For a local GPU, see [Local image generation](#local-image-generation).
3. Open **Draw**, pick a mode, and assign cast references if needed.
4. Run **AI draft** or go straight to the preview to edit the full prompt, then confirm to generate.
5. Switch to **Vision** to pick an image, edit the question, and analyze it.

## Providers

| Provider | Supported Models | Notes |
| :--- | :--- | :--- |
| **APIMart** | Seedream 5.5, Seedream 5.0 Flash, GPT Image 2, GPT Image 2.6 Sunburst / Flare, Nano Banana 2, Gemini Nano Banana 3, Kling V4 Image, MiniMax H3 Image, Grok Imagine 2.0 Ext | Built-in presets |
| **OpenRouter** | Seedream 5.5, Seedream 5.0 Flash, GPT Image 2, GPT Image 2.6 Sunburst / Flare, Nano Banana 2 (Preview), Gemini Nano Banana 3, MiniMax H3 Image | [Images API](https://openrouter.ai/docs/guides/overview/multimodal/image-generation) for both generation and editing; inline references |
| **OpenAI / Custom Image** | OpenAI and Images API compatible endpoints | Returns `data[0].b64_json` (JPEG/PNG); multipart `/images/edits` for image inputs |
| **Local · ComfyUI** | Standard SD / SDXL checkpoints | Built-in text and image workflows, or import compatible API JSON |
| **Local · SD WebUI / Forge** | Current or selected checkpoint | Automatic1111 API: `txt2img` and `img2img` |
| **Local · OpenAI compatible** | Self-hosted Images API | Inline `b64_json`; multipart `/images/edits` for image inputs |
| **Custom Vision** | OpenAI Chat Completions compatible vision models | Requires image input support on `/chat/completions` |

**OpenRouter (v1.0.1):** In **Models & defaults**, select **OpenRouter** for image generation and save your key in the extension. If you already saved one here for OpenRouter vision, it is shared. A native chat key alone cannot generate images. GPT Image uses quality (default: Medium) instead of a resolution tier. Up to 10 reference images are sent inline at confirmation. The eight presets match the original model IDs. For Grok Imagine 2.0 Ext or Kling V4 Image, select APIMart explicitly. There is no automatic provider fallback.

For custom cloud endpoints, enter an HTTPS base URL such as `https://example.com/v1`.

### Local image generation

**New in v1.1.0.** Run your own image service first. The extension connects from the **browser**, not the SillyTavern server. It does not install models, start services or open ports.

1. In **Models & defaults → Images**, choose a **Local** provider. Use the API root, not a generation URL:
   - **ComfyUI** — `http://127.0.0.1:8188`. Use a checkpoint that works in a standard `CheckpointLoaderSimple` graph.
   - **SD WebUI / Forge** — `http://127.0.0.1:7860`. Enable `--api`. Keep the current checkpoint or request a per-job override with restoration; avoid changing models on a shared server.
   - **OpenAI compatible** — e.g. `http://127.0.0.1:8080/v1`. Requires an **Images** API, not just chat completions.
2. Leave the key blank for a service without authentication. Otherwise save a Bearer key (WebUI also accepts `username:password` for Basic authentication). Credentials are scoped to the adapter and base URL. Use HTTPS outside loopback.
3. **Test connection** and **Refresh models** only read the selected endpoint. Select a model or enter its exact name manually. Model discovery does not guarantee image support. If `/models` is unavailable on a compatible API, enter the ID manually.
4. In **Draw**, remove all references (including the card cover) for text-to-image, or select your images and check their numbers in the preview. ComfyUI and WebUI offer size, steps, CFG and denoise. Denoise applies to a base image, not to control-only inputs. References guide the model; they do not guarantee identity or precise edits. **AI draft** and refinement still use the active chat model and may cost money.

**Multiple references** (up to 10 total, including the base):

- **ComfyUI** — The built-ins accept zero or one image. Import a matching workflow for each additional count. Try the [two-image IPAdapter template](docs/workflows/dual-ipadapter.json): save the raw JSON and use **Import workflow** in the extension. Requires compatible [ComfyUI_IPAdapter_plus](https://github.com/cubiq/ComfyUI_IPAdapter_plus) nodes, STANDARD adapter weights and CLIP Vision on the GPU host. Image 1 is the starting image and image 2 guides appearance. No model files are bundled.
- **SD WebUI / Forge** — Choose **Load ControlNet**, then **Add control unit** for each extra image. Select its control model, preprocessor and weight. For example: image 1 is the base, image 2 feeds a pose unit and image 3 a depth unit. Only the first required units run, up to the server limit or nine units. Requires a compatible ControlNet extension and its model/module discovery APIs. If the configuration cannot be verified, no images are submitted.
- **Local OpenAI compatible** — Uses multipart `image` for a single image or ordered `image[]` parts for multiple images. Check the model and server limit first. There is no single-image retry.

When editing, explicitly include the selected illustration alongside manual references to keep it as the base. The preview shows the mapping. For ComfyUI and WebUI, the original can be the last numbered image and still go to the base slot; the others stay in order. OpenAI-compatible APIs receive all images in the displayed order.

<details>
<summary>Connecting from a phone, CORS and ComfyUI workflow imports</summary>

`127.0.0.1` always means the device running the browser. On a phone, use a reachable private address or a trusted HTTPS endpoint for the GPU computer. HTTP accepts loopback, private IPv4 and Tailscale-range IPs. Browsers may block mixed content or require local network permission. Never expose an unauthenticated API to the public internet.

Allow only the exact SillyTavern **origin** (scheme, host and port) on the image service. For example, if you open `http://127.0.0.1:8000` on the same PC, use `--enable-cors-header http://127.0.0.1:8000` for ComfyUI, or `--api --cors-allow-origins http://127.0.0.1:8000` for compatible WebUI builds. Replace that origin with yours. These are **image service** flags, not SillyTavern flags. A successful GET does not prove the server allows cross-origin POSTs.

**ComfyUI:** No import is required. For a custom graph, use **File → Export (API)** and import trusted JSON (≤128 KiB), not canvas JSON. One workflow is saved per exact image count (0–10). Every connected `LoadImage` counts once. A base linked to `VAEEncode` comes first, then remaining nodes in ascending numeric ID order. Check the node IDs in the preview. Edits and redraws with an image require a base. Supported: one standard checkpoint, separate positive/negative `CLIPTextEncode` nodes, one `KSampler`, `VAEDecode` and one `SaveImage` or `PreviewImage`; `EmptyLatentImage` for text or `LoadImage → [ImageScale] → VAEEncode` for an image. Also supported: `LoraLoader`, `CLIPSetLastLayer`, chained `ControlNetApplyAdvanced` with `ControlNetLoader` (optional `Canny`), and `IPAdapter` / `IPAdapterAdvanced` with `IPAdapterUnifiedLoader` (no masks, negative images or separate vision input). Unconnected nodes, arbitrary custom nodes and multi-stage graphs are rejected. The adapter keeps the negative prompt, sampler, scheduler and supported LoRAs, but supplies the final positive prompt, checkpoint, size, steps, CFG, denoise, random seed, single-image batch and filenames. **Reset workflows** clears all imports and restores the two built-ins. References remain in ComfyUI's `input` directory; server outputs and history are separate from the SillyTavern gallery.

</details>

## Notes

- **API keys**: Stored in plain text in `user/files/ais-api-keys-v1.bin`; spending-limited keys are recommended. Built-in providers share one key across image and vision, while custom endpoints are scoped by purpose and base URL. DeepSeek, OpenAI, and OpenRouter vision fall back to native SillyTavern keys when left blank.
- **Requests & temporary uploads**: AI drafting sends text only; references are sent upon image generation confirmation. On APIMart, GPT Image 2.6 auto quality may reserve the maximum charge initially. Reference generation with Kling V4 Image or Grok Imagine 2.0 Ext uploads a metadata-stripped copy to APIMart (temporary link valid for 3 days) after confirmation.
- **Requirements**: HTTPS or `localhost`, with browser support for Web Crypto, Canvas, and CORS.
- **Offline tests**: Run `node tests/isolated.mjs`, `node tests/local.mjs` and `node tests/languages.mjs` with Node.js 22.15+ (mocked, no real keys).

## License

[AGPL-3.0](LICENSE)