<div align="center">

# AI Image Studio

**Story illustration and vision extension for SillyTavern**

English · [简体中文](README.zh-CN.md)

[Example](#example) · [Features](#features) · [Install](#install) · [Quick Start](#quick-start) · [Providers](#providers)

</div>

Adds story illustration, next-action previews, image editing, gallery management, and standalone vision to SillyTavern. Pulls context from the current message, character cards, lorebooks, and MVU state, binds reference images per character, and lets you edit the full prompt before submitting.

> [!NOTE]
> The interface and prompt language follow SillyTavern's locale (Simplified Chinese for Chinese locales, English for all others) after a reload. Native generation, captioning, and commands remain unaffected.

## Example

> At blue hour, Mara reaches the end of a windswept pier. A tiny brass swallow folds its wings on her glove. Across the water, the last lighthouse goes dark.

<p align="center">
  <img src="docs/demo/demo.webp" alt="A lighthouse keeper in yellow lifts a lantern above a brass swallow against a teal sea" height="440">&nbsp;&nbsp;&nbsp;<img src="docs/demo/edited.webp" alt="The keeper and swallow in the same composition under falling snow and a green aurora" height="440">
</p>
<p align="center">
  <sub>Left: Next action (Mara raises the lantern, the swallow flies) · Right: Edit (snowy aurora night)</sub><br>
  <sub>Generated with Seedream 5.0 Flash on APIMart; the edit uses the left image as its base.</sub>
</p>

<p align="center">
  <img src="docs/demo/en-next.webp" alt="Choosing a story branch and describing the lighting" height="500">&nbsp;&nbsp;&nbsp;<img src="docs/demo/en-preview.webp" alt="Reviewing an editable AI draft before generating" height="500">
</p>
<p align="center">
  <sub>Left: Choose one action · Right: Review the complete prompt</sub>
</p>

<p align="center">
  <img src="docs/demo/en-edit.webp" alt="Editing the selected image with one instruction" height="500">&nbsp;&nbsp;&nbsp;<img src="docs/demo/en-vision.webp" alt="Asking a vision model about the illustration and reviewing its description" height="500">
</p>
<p align="center">
  <sub>Left: Edit the selected image · Right: Ask about lighting and color (mobile demo with DeepSeek Flash)</sub>
</p>

## Features

- **Four generation modes**: **Scene**, **Next action** (preview only, without sending a reply), **Portrait**, and **Custom**. AI drafting uses your active chat completion model without changing the chat connection.
- **Per-character references**: Select cast members and bind references per person (character cover, saved character reference, gallery image, or local upload). Character descriptions, lorebooks, and MVU state are pulled in automatically and remain editable in the preview.
- **Lock build**: Inspect and temporarily adjust extracted body descriptions while keeping the card's original wording. Automatically skipped on face close-ups.
- **Edit and redraw**: Pick any existing image to edit or redraw. **Edit** refines only the new instruction, while **Redraw** reopens the original prompt; both use the selected image as the base and save a new copy.
- **Standalone vision**: Pick a gallery or local image, edit the question, and send only the image and question without chat history.
- **Gallery management**: **My gallery** opens on the current character and switches to other folders or all images. Supports swipe left/right, `‹` / `›`, and arrow keys across pages, with quick actions to set as reference, save as character reference, run vision, or delete. Deleting from chat removes the gallery original by default after checking visible saved chats to skip shared images.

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
