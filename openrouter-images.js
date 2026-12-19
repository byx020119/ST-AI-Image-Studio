import { tr } from './i18n.js';

// Fixed subset of GET /api/v1/images/models. Image-only models use POST /images,
// not chat completions, OpenAI multipart edits or APIMart's task API.
const common = ['9:16', '16:9', '1:1', '4:3', '3:4', '3:2', '2:3', '21:9'];
const portrait = [...common, '4:5', '5:4'];
const wide = [...portrait, '2:1', '1:2', 'auto'];
const seed = { ratios: wide, tiers: ['1K', '1.5K', '2K'] };
const gpt = { ratios: wide, qualities: ['medium', 'low', 'high', 'auto'] };
const gpt26 = { ...gpt, qualities: [...gpt.qualities, 'xhigh', 'max'] };
const banana = { ratios: portrait, tiers: ['1K', '2K'] };
const catalog = {
    'bytedance-seed/seedream-5-5': ['Seedream 5.5', seed],
    'bytedance-seed/seedream-5-0-flash': ['Seedream 5.0 Flash', seed],
    'openai/gpt-image-2': ['GPT Image 2', gpt],
    'openai/gpt-image-2.6-sunburst': ['GPT Image 2.6 Sunburst', gpt26],
    'openai/gpt-image-2.6-flare': ['GPT Image 2.6 Flare', gpt26],
    'google/gemini-3.1-flash-image-preview': ['Nano Banana 2', banana],
    'google/gemini-nano-banana-3': ['Gemini Nano Banana 3', banana],
    'minimax/minimax-h3-image': ['MiniMax H3 Image', { ratios: wide, tiers: ['1K', '2K'] }],
};
export const routerImages = Object.freeze(Object.fromEntries(Object.entries(catalog).map(([id, [name]]) => [id, name])));

function capabilities(model) {
    if (!Object.hasOwn(catalog, model)) throw Error(tr('生图服务商不支持此模型，请重新选择。'));
    return catalog[model][1];
}

// All eight endpoints allow at least the extension's ten-image limit.
const referenceLimit = 10;

export function routerFields(model) {
    const { ratios, tiers, qualities } = capabilities(model);
    const fields = { ratio: [tr('画幅'), ...ratios] };
    // OpenRouter ignores resolution tiers for GPT Image; quality is the actual control.
    if (qualities) fields.quality = [tr('画质'), ...qualities];
    if (tiers) fields.tier = [tr('分辨率'), ...tiers];
    return fields;
}

export function routerPayload(model, prompt, options, images) {
    const { ratios, tiers, qualities } = capabilities(model);
    if (!ratios.includes(options?.ratio) || (tiers ? !tiers.includes(options.tier) || options.quality !== undefined
        : !qualities.includes(options.quality) || options.tier !== undefined)) {
        throw Error(tr('请核对 OpenRouter 的画幅、分辨率或画质。'));
    }
    if (images.length > referenceLimit || images.some(url => typeof url !== 'string' || !url.startsWith('data:image/jpeg;base64,'))) {
        throw Error(tr('参考图数量或格式不符合要求。'));
    }
    const body = {
        model, prompt, n: 1, response_format: 'b64_json', provider: { allow_fallbacks: false },
        aspect_ratio: options.ratio,
        ...(tiers ? { resolution: options.tier } : { quality: options.quality }),
    };
    if (images.length) body.input_references = images.map(url => ({ type: 'image_url', image_url: { url } }));
    return body;
}