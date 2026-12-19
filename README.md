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
2. Expand **Models & defaults**, select your image and vision providers/models, and save your API keys (defaults: APIMart Seedream 5.5 / DeepSeek Flash).
3. Open **Draw**, pick a mode, and assign cast references if needed.
4. Run **AI draft** or go straight to the preview to edit the full prompt, then confirm to generate.
5. Switch to **Vision** to pick an image, edit the question, and analyze it.

## Providers

| Provider | Supported Models | Notes |
| :--- | :--- | :--- |
| **APIMart** | Seedream 5.5, Seedream 5.0 Flash, GPT Image 2, GPT Image 2.6 Sunburst / Flare, Nano Banana 2, Gemini Nano Banana 3, Kling V4 Image, MiniMax H3 Image, Grok Imagine 2.0 Ext | Built-in presets |
| **OpenRouter** | Seedream 5.5, Seedream 5.0 Flash, GPT Image 2, GPT Image 2.6 Sunburst / Flare, Nano Banana 2 (Preview), Gemini Nano Banana 3, MiniMax H3 Image | [Images API](https://openrouter.ai/docs/guides/overview/multimodal/image-generation) for both generation and editing; inline references |
| **OpenAI / Custom Image** | OpenAI and Images API compatible endpoints | Returns `data[0].b64_json` (JPEG/PNG); multipart `/images/edits` for image inputs |
| **Custom Vision** | OpenAI Chat Completions compatible vision models | Requires image input support on `/chat/completions` |

**OpenRouter (v1.0.1):** In **Models & defaults**, select **OpenRouter** for image generation and save your key in the extension. If you already saved one here for OpenRouter vision, it is shared. A native chat key alone cannot generate images. GPT Image uses quality (default: Medium) instead of a resolution tier. Up to 10 reference images are sent inline at confirmation. The eight presets match the original model IDs. For Grok Imagine 2.0 Ext or Kling V4 Image, select APIMart explicitly. There is no automatic provider fallback.

For custom endpoints, enter an HTTPS base URL such as `https://example.com/v1`.

## Notes

- **API keys**: Stored in plain text in `user/files/ais-api-keys-v1.bin`; spending-limited keys are recommended. Built-in providers share one key across image and vision, while custom endpoints are scoped by purpose and base URL. DeepSeek, OpenAI, and OpenRouter vision fall back to native SillyTavern keys when left blank.
- **Requests & temporary uploads**: AI drafting sends text only; references are sent upon image generation confirmation. On APIMart, GPT Image 2.6 auto quality may reserve the maximum charge initially. Reference generation with Kling V4 Image or Grok Imagine 2.0 Ext uploads a metadata-stripped copy to APIMart (temporary link valid for 3 days) after confirmation.
- **Requirements**: HTTPS or `localhost`, with browser support for Web Crypto, Canvas, and CORS.
- **Offline tests**: Run `node tests/isolated.mjs` and `node tests/languages.mjs` with Node.js 22.15+ (mocked, no real keys).

## License

[AGPL-3.0](LICENSE)