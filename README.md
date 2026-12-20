<div align="center">

# AI Image Studio

**Story illustration, image editing, and vision extension for SillyTavern—built for frontier cloud and local image models**

English · [简体中文](README.zh-CN.md)

[Highlights](#highlights) · [Example](#example) · [Install](#install) · [Quick Start](#quick-start) · [Providers](#providers) · [Local Image Generation](#local-image-generation)

</div>

<p align="center">
  <img src="docs/demo/demo.webp" alt="Character card cover compared with the generated first-person scene illustration" width="100%">
</p>
<p align="center">
  <sub>Left: Character card cover · Right: First-person illustration generated from the current chat scene</sub>
</p>

## Highlights

- **Frontier cloud + local image generation**: Built natively for next-generation semantic models including **Seedream, GPT Image, Nano Banana, Kling, and Grok**—no tag-stitching or weight syntax required—while also connecting directly to local **ComfyUI, SD WebUI / Forge**, and OpenAI-compatible image services.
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
- **Lock outfit**: Enable this under the character and reference settings to keep outfits tied to their image numbers in the draft and final prompt instead of following wardrobe changes in the story. Assign each person their own reference. The drafting AI cannot see images. Optionally type details, or choose **Read outfit**, review the image and question, confirm the vision request, then edit and apply the result. Toggling the lock makes no request. Vision processes one selected image at a time and may cost extra.
- **Fixed prompt presets**: Expand **Fixed prompt** in **Draw** or **Edit**. Save named presets to your account for details such as build, outfit or style. Select several in sequence and optionally add one-time text. Tap a name to edit, or × to deselect without deleting it. New drawings start with none selected.
  - **Append verbatim (default)**: Add the selected text at the end of the preview in selection order without sending it to the text model. You can preview an edit using just this text.
  - **Blend into AI draft**: Enable this option and tap **AI draft** or **Refine** to send selected text and one-time additions to your chat model for integration into the prompt. Text charges may apply. No separate block is appended. Preset names and unselected entries are not sent. The model may paraphrase or miss details. Review and edit the full preview in either mode; anything you remove stays removed on submission.
- **Check image**: Open this action below an old or new chat illustration or in the full-size gallery viewer. Review the finished image and saved final prompt before confirming one billable request to your selected vision model. See a short verdict, discrepancies and an editable correction from the same vision call. Expand **Full checklist** for all findings. If the model flags mismatches or partial matches but omits an edit prompt, the extension drafts one locally from those findings without another request. Review the draft or type your own changes. Unclear findings are not used to draft edits. **Use in Edit** carries the same image and edit instructions into the editor without another model call. Review and confirm separately to generate. Gallery edits need an open chat and add the result as a new illustration there. The gallery only matches exact image paths in the open chat; paste the prompt if no unique match exists. Chat history, edit sources and references are not sent. Hidden details and likeness to other images may be unverifiable. Judgments can be wrong. No automatic edits, regeneration or chat writes.
- **Generation status and errors**: After confirmation, the current step is shown. Asynchronous services show **Submitted** only after returning a task ID; synchronous requests show that a response is pending. Failures show available provider messages, codes and task IDs, filtering sensitive details, web pages and oversized responses. Missing reasons are not guessed. No automatic retries or AI calls to interpret errors.
- **Edit and redraw**: Select any existing image to keep iterating. **Edit** refines only the new instruction and any presets you explicitly link, while **Redraw** reopens the original prompt. Both use the selected image as the base and save a new copy without overwriting.
- **Standalone vision**: Pick a gallery or local image, edit the question, and send only the image and question—no chat history attached.
- **Gallery and safe deletion**: **My gallery** opens on the current character and switches to other folders or all images, with swipe left/right, `‹` / `›`, and arrow-key navigation across pages. Deleting from chat removes the gallery original by default after checking visible saved chats to skip shared images.
- **Delete gallery**: Even after removing a card, select its folder in **My gallery**, choose **Delete gallery** and verify the name and count. This permanently removes unused JPG, PNG and WebP originals across all pages, including images saved by other tools. It never deletes chats or offers a global wipe. Checks read originals, visible chats and leftover chats with matching names or saved folder mappings. Stock hosts cannot reliably list every orphaned save. Back up first and avoid concurrent edits. Cleared galleries disappear from the extension until refilled; the empty directory stays on disk.

## Install

### Via Extension Manager

1. Open **Extensions → Install extension** in SillyTavern.
2. Paste the Git URL below and install:

```text
https://github.com/byx020119/ST-AI-Image-Studio.git
```

3. Reload SillyTavern.

### Manual Install

Place the extracted `ST-AI-Image-Studio` folder inside your account's `extensions/` directory so the manifest is at `extensions/ST-AI-Image-Studio/manifest.json`, then reload. Do not install with both methods.

- Tested on **SillyTavern 1.19.1**; no server plugin or extra dependencies required.

## Quick Start

1. Click the brush icon next to the chat input, or open **Extensions → AI Image Studio** (the brush can be hidden in settings).
2. Expand **Models & defaults**, select your cloud or local image and vision providers/models, and save your API keys for cloud providers (defaults: APIMart Seedream 5.5 / DeepSeek Flash).
3. Open **Draw**, pick a mode, and assign cast references if needed.
4. Run **AI draft** or go straight to the preview to edit the full prompt, then confirm to generate.
5. Switch to **Vision** to pick an image, edit the question, and analyze it.

## Providers

| Provider | Supported Models | Notes |
| :--- | :--- | :--- |
| **APIMart** | Seedream 5.5, Seedream 5.0 Flash, GPT Image 2, GPT Image 2.6 Sunburst / Flare, Nano Banana 2, Gemini Nano Banana 3, Kling V4 Image, MiniMax H3 Image, Grok Imagine 2.0 Ext | Built-in presets |
| **OpenRouter** | Seedream 5.5, Seedream 5.0 Flash, GPT Image 2, GPT Image 2.6 Sunburst / Flare, Nano Banana 2 (Preview), Gemini Nano Banana 3, MiniMax H3 Image | [Images API](https://openrouter.ai/docs/guides/overview/multimodal/image-generation) for both generation and editing; inline references |
| **OpenAI / Custom Image** | OpenAI and Images API compatible cloud or local endpoints | Returns `data[0].b64_json` (JPEG/PNG); multipart `/images/edits` for image inputs |
| **Custom Vision** | OpenAI Chat Completions compatible vision models | Requires image input support on `/chat/completions` |

**OpenRouter (v1.0.1):** In **Models & defaults**, select **OpenRouter** for image generation and save your key in the extension. If you already saved one here for OpenRouter vision, it is shared. A native chat key alone cannot generate images. GPT Image uses quality (default: Medium) instead of a resolution tier. Up to 10 reference images are sent inline at confirmation. The eight presets match the original model IDs. For Grok Imagine 2.0 Ext or Kling V4 Image, select APIMart explicitly. There is no automatic provider fallback.

For custom cloud endpoints, enter an HTTPS base URL such as `https://example.com/v1`.

## Local Image Generation

Start your local image service first, then select the local provider under **Models & defaults → Images** and enter its base URL:

| Service | Example URL (same machine) | Setup |
| :--- | :--- | :--- |
| **ComfyUI** | `http://127.0.0.1:8188` | Select an SD or SDXL checkpoint; built-in workflows support text-to-image and single-image reference |
| **SD WebUI / Forge** | `http://127.0.0.1:7860` | Start with `--api`; can reuse the currently loaded checkpoint |
| **OpenAI compatible** | `http://127.0.0.1:8080/v1` | Requires Images API support, plus `/images/edits` for editing |

Click **Test connection → Refresh models** to select a model (or type the model name manually). For text-only generation, deselect all reference images, including the character card cover.

<details>
<summary><strong>Connecting from a phone & CORS setup</strong></summary>

<br>

The browser connects directly to the image service. When opening SillyTavern on a phone, replace `127.0.0.1` with the LAN IP of the machine running the image service. Do not expose unauthenticated local services to the public internet.

If the browser reports a CORS error, allow your exact SillyTavern origin (including scheme and port) in the service's startup flags. For example, if SillyTavern runs at `http://127.0.0.1:8000`:

- **ComfyUI**: `--enable-cors-header http://127.0.0.1:8000`
- **SD WebUI / Forge**: `--api --cors-allow-origins http://127.0.0.1:8000`

> If you open SillyTavern over HTTPS, the browser may block mixed-content requests to HTTP local addresses.

</details>

<details>
<summary><strong>Using multiple reference images locally</strong></summary>

<br>

Up to 10 images (including the base image) can be sent, depending on model and backend limits. Review each image's role in the preview before submitting:

- **ComfyUI**: Import an API workflow matching the number of image inputs. You can try the [two-image IPAdapter template](docs/workflows/dual-ipadapter.json) (Image 1 as base, Image 2 for appearance), which requires [ComfyUI_IPAdapter_plus](https://github.com/cubiq/ComfyUI_IPAdapter_plus), STANDARD weights, and CLIP Vision.
- **SD WebUI / Forge**: Requires ControlNet. Click **Load ControlNet** and add one control unit per reference image after the base.
- **OpenAI compatible**: Sends images in preview order; make sure the endpoint supports multi-image edits.

</details>

## Notes

- **API keys**: Stored in plain text in `user/files/ais-api-keys-v1.bin`—keep this file and account backups private; spending-limited keys are recommended. Built-in providers share one key across image and vision, while custom endpoints are scoped by purpose and base URL. DeepSeek, OpenAI, and OpenRouter vision fall back to native SillyTavern keys when left blank.
- **Costs & request boundaries**: Even when generating images locally, **AI draft** and prompt refinement still call your active chat model and may incur charges. AI drafting sends text only. Vision and generation each send images to their own model only after separate confirmation. On APIMart, GPT Image 2.6 auto quality may reserve the maximum charge initially. Reference generation with Kling V4 Image or Grok Imagine 2.0 Ext uploads a metadata-stripped copy to APIMart (temporary link valid for 3 days) after confirmation.
- **Requirements**: HTTPS or `localhost`, with browser support for Web Crypto, Canvas, and CORS.
- **Offline tests**: Run `node tests/isolated.mjs`, `node tests/languages.mjs`, and `node tests/local.mjs` with Node.js 22.15+ (mocked, no real keys).

## License

[AGPL-3.0](LICENSE)
