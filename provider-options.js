import { tr } from './i18n.js';
import { routerFields } from './openrouter-images.js';
import { isLocal, localFields, localLimit } from './local-images.js';

export const hasAdvancedOutput = route => route.provider === 'apimart' && route.model === 'seedream-5-5';

export const requiresPublicRefs = route => route.provider === 'apimart' && ['kling-v4-image', 'grok-imagine-2.0-ext'].includes(route.model);
export function maxReferences(route) {
    if (isLocal(route.provider)) return localLimit(route);
    return route.provider === 'apimart' && route.model === 'grok-imagine-2.0-ext' ? 5 : 10;
}

export function validateReference(route, width, height) {
    if (route.provider !== 'apimart') return;
    const min = Math.min(width, height), ratio = Math.max(width, height) / min;
    if (route.model === 'kling-v4-image' && (min < 300 || ratio > 2.5))
        throw Error(tr('参考图不符合 Kling 要求：短边至少 300 像素，长宽比不超过 2.5。'));
    if (route.model === 'minimax-h3-image' && (min < 128 || ratio > 4))
        throw Error(tr('参考图不符合 MiniMax 要求：短边至少 128 像素，长宽比不超过 4。'));
    if (route.model === 'seedream-5-0-flash' && (min < 15 || ratio > 16)) throw Error(tr('参考图尺寸不符合 Seedream Flash 要求。'));
}

// Use the same capabilities for the controls and the final request validation.
function marketFields(model) {
    const ratios = ['9:16', '16:9', '1:1', '4:3', '3:4', '3:2', '2:3'];
    if (model === 'grok-imagine-2.0-ext') return { ratios };
    ratios.push('auto', '21:9');
    if (model === 'kling-v4-image') return { ratios, tiers:['2K'] };
    if (model === 'seedream-5-0-flash') return { ratios:[...ratios,'2:1','1:2'], tiers:['1K','1.5K','2K'] };
    return { ratios:[...ratios,'4:5','5:4'], tiers:['1K','2K'] };
}

export function outputFields(route) {
    if (isLocal(route.provider)) return localFields(route.provider);
    if (route.provider === 'openrouter') return routerFields(route.model);
    if (route.provider !== 'apimart') return { size: [tr('尺寸'), '1024x1536', '1536x1024', '1024x1024', 'auto'] };
    const { ratios, tiers } = marketFields(route.model);
    const fields = { ratio: [tr('画幅'), ...ratios] };
    if (tiers) fields.tier = [tr('分辨率'), ...tiers];
    return fields;
}

function seedreamOptions(o) {
    if (!o || !['1K','1.5K','2K'].includes(o.tier) || !['jpeg','png'].includes(o.format) || !['auto','opaque','transparent'].includes(o.background) || typeof o.watermark !== 'boolean' || typeof o.moderation !== 'boolean') throw new Error(tr('请刷新页面并检查 Seedream 专属设置'));
    const result = { output_format: o.background === 'transparent' ? 'png' : o.format, background: o.background, watermark: o.watermark, nsfw_check: o.moderation };
    if (o.ratio === 'auto') return { ...result, size: o.tier };
    if (o.ratio === 'custom') {
        const m = /^(\d{1,5})\s*[x×X]\s*(\d{1,5})$/.exec(String(o.pixels).trim());
        const w = Number(m?.[1]), h = Number(m?.[2]);
        if (!m || w*h < 921600 || w*h > 8294400 || w/h < 1/16 || w/h > 16) throw new Error(tr('自定义尺寸无效：总像素须在 921600–8294400 之间，宽高比在 1:16–16:1 之间'));
        return { ...result, size: `${w}x${h}` };
    }
    if (!['1:1','4:3','3:4','16:9','9:16','3:2','2:3','21:9','2:1','1:2'].includes(o.ratio)) throw new Error(tr('无效的画幅比例'));
    return { ...result, size: o.ratio, resolution: o.tier };
}

export function marketOptions(model, o) {
    if (model === 'seedream-5-5') return seedreamOptions(o);
    const { ratios, tiers } = marketFields(model);
    if (!tiers) {
        if (!ratios.includes(o.ratio) || o.tier !== undefined) throw Error(tr('请核对 Grok 画幅。'));
        return { size: o.ratio };
    }
    if (!ratios.includes(o.ratio) || !tiers.includes(o.tier)) throw Error(tr('请核对画幅与分辨率。'));
    return { size: o.ratio, resolution: model.startsWith('gpt-image-') ? o.tier.toLowerCase() : o.tier };
}