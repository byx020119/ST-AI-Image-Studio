<div align="center">

# AI Image Studio

**Story illustration, image editing, and vision extension for SillyTavern**

English · [简体中文](README.zh-CN.md)

[Example](#example) · [Features](#features) · [Install](#install) · [Quick Start](#quick-start) · [Providers](#providers)

</div>

Built for next-generation semantic image generation and editing models instead of legacy tag-stitching or complex local node workflows. AI Image Studio automatically reads the current scene, character cards, lorebooks, and MVU state—at its simplest, just click **AI draft** and **Confirm** to get a high-consistency illustration faithful to both the story and character design. You still keep full creative freedom: add a few words to steer the idea, edit the complete prompt before generating, or switch to **Custom** mode, alongside next-action previews, natural-language image editing, and standalone vision.

> [!NOTE]
> The interface and prompt language follow SillyTavern's locale (Simplified Chinese for Chinese locales, English for all others) after a reload. Native generation, captioning, and commands remain unaffected.

## Example

> At blue hour, Mara reaches the end of a windswept pier. A tiny brass swallow folds its wings on her glove. Across the water, the last lighthouse goes dark.

<p align="center">
  <img src="docs/demo/demo.webp" alt="A lighthouse keeper in yellow lifts a lantern above a brass swallow against a teal sea" height="440">&nbsp;&nbsp;&nbsp;<img src="docs/demo/edited.webp" alt="The keeper and swallow in the same composition under falling snow and a green aurora" height="440">
</p>
<p align="center">
  <sub>Left: Next-action preview (without sending a reply) · Right: Direct edit from the left image</sub><br>
  <sub>Generated with Seedream 5.0 Flash on APIMart; the edit keeps Mara, the lantern, the swallow, and the composition while swapping dusk for a snowy aurora night.</sub>
</p>

<p align="center">
  <img src="docs/demo/en-next.webp" alt="Choosing a story branch and describing the lighting" height="500">&nbsp;&nbsp;&nbsp;<img src="docs/demo/en-preview.webp" alt="Reviewing an editable AI draft before generating" height="500">
</p>
<p align="center">
  <sub>Left: Preview a next action · Right: Review and edit the complete prompt</sub>
</p>

<p align="center">
  <img src="docs/demo/en-edit.webp" alt="Editing the selected image with one instruction" height="500">&nbsp;&nbsp;&nbsp;<img src="docs/demo/en-vision.webp" alt="Asking a vision model about the illustration and reviewing its description" height="500">
</p>
<p align="center">
  <sub>Left: Natural-language image editing · Right: Standalone vision for lighting and color (mobile demo with DeepSeek Flash)</sub>
</p>

## Features

- **Automatic scene understanding, two-click ease, full freedom**: Automatically reads the current message, strips thinking blocks, status panels, and trailing action choices, and anchors to the latest visible moment. Click **AI draft → Confirm** for effortless story-accurate illustrations, add a few words to flesh out an idea, edit the full prompt directly, or switch to **Custom** mode to draw anything from scratch.
- **High-consistency cast and framing**: Pulls character descriptions, lorebooks, and MVU state automatically, with cast selection, per-person reference binding (character cover, saved character reference, gallery, or local upload), and first-person viewpoint support. Single-character shots preserve off-screen interaction cues rather than falling back to stiff poses. Enable **Lock build** to keep the card's original body wording and adjust it temporarily in the preview (skipped automatically on face close-ups).
- **Next-action previews and prompt checks**: Switch to **Next action** to preview where a story branch goes without sending a reply or cluttering the chat, or use **Portrait** for character sheets. AI drafting runs on your active chat completion model without changing your chat connection, lets you inspect the drafting plan before submitting, and flags framing mismatches or uncast mentioned characters.
- **Frontier cloud models and natural-language edits**: Skips legacy tag workflows in favor of modern semantic models including Seedream, GPT Image, Nano Banana, Kling, and Grok. Select any existing image to **Edit** with plain-language instructions (refining only the requested change) or **Redraw** from the original prompt; both save a new copy without overwriting.
- **Standalone vision and safe gallery**: Includes a standalone **Vision** panel that sends only your chosen image and editable question—no chat history attached. **My gallery** reads directly from your SillyTavern account storage with character filtering and cross-page swipe/key navigation; deleting from chat removes the gallery original by default after checking visible saved chats to skip shared images.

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
| **OpenAI / Custom Image** | OpenAI and Images API compatible endpoints | Returns `data[0].b64_json` (JPEG/PNG); multipart `/images/edits` for image inputs |
| **Custom Vision** | OpenAI Chat Completions compatible vision models | Requires image input support on `/chat/completions` |

For custom endpoints, enter an HTTPS base URL such as `https://example.com/v1`.

## Notes

- **API keys**: Stored in plain text in `user/files/ais-api-keys-v1.bin`; spending-limited keys are recommended. Built-in providers share one key across image and vision, while custom endpoints are scoped by purpose and base URL. DeepSeek, OpenAI, and OpenRouter vision fall back to native SillyTavern keys when left blank.
- **Requests & temporary uploads**: AI drafting sends text only; references are sent upon image generation confirmation. GPT Image 2.6 auto quality may reserve the maximum charge initially. Reference generation with Kling V4 Image or Grok Imagine 2.0 Ext uploads a metadata-stripped copy to APIMart (temporary link valid for 3 days) after confirmation.
- **Requirements**: HTTPS or `localhost`, with browser support for Web Crypto, Canvas, and CORS.
- **Offline tests**: Run `node tests/isolated.mjs` and `node tests/languages.mjs` with Node.js 22.15+ (mocked, no real keys).

## License

[AGPL-3.0](LICENSE)
