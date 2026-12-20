import { tr } from './i18n.js';
// Scale camera photos before storing them; do not persist EXIF or card data.
export async function portraitUpload(file) {
    const url = URL.createObjectURL(file);
    try {
        const img = new Image();
        img.src = url;
        await img.decode();
        const scale = Math.min(1, 2048 / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/jpeg', 0.95);
    } finally { URL.revokeObjectURL(url); }
}

// Per-request controls never write to the global model configuration.
import { cleanBrief } from './brief.js';
import { modelOutput } from './models.js';

export function studioPanel(dialog, defaults, draft, change) {
    const el = name => dialog.querySelector('#sr-' + name);
    el('supplement').innerHTML = `<label for="sr-notes">${draft.editImage ? tr('想修改什么？') : tr('画面要求（选填）')}</label>
        <textarea id="sr-notes" maxlength="1000" rows="3" placeholder="${draft.editImage ? tr('例如：保留人物和服装，把背景换成月夜。') : tr('例如：第一人称，窗边的人回头看向我。')}"></textarea>`;
    if (typeof draft.recipe?.notes === 'string') el('notes').value = draft.recipe.notes.slice(0, 1000);
    el('notes').oninput = change;
    if (!draft.target.advancedOutput) {
        const controls = modelOutput(el, draft, change);
        return { ...controls, get framing() { return controls.framing; }, get notes() { return cleanBrief(el('notes').value); } };
    }
    const options = { ...defaults };
    const old = !draft.previousModel || draft.previousModel.model === draft.target.request.model && (!draft.previousModel.provider || draft.previousModel.provider === draft.target.request.provider) ? draft.previousOptions : null;
    if (old) {
        for (const key of ['ratio','tier','background','format']) {
            if (Array.from(document.querySelectorAll(`[data-advanced-output="${key}"] option`)).some(x => x.value === old[key])) options[key] = old[key];
        }
        if (typeof old.pixels === 'string') options.pixels = old.pixels.slice(0, 16);
    }
    el('output').innerHTML = `<div class="sr-direction-row"><label>${tr('画幅')}<select id="sr-ratio"></select></label><label id="sr-tier-label">${tr('清晰度')}<select id="sr-tier"></select></label><label id="sr-pixels-label" hidden>${tr('尺寸')}<input id="sr-pixels" maxlength="16" placeholder="${tr('宽x高')}"></label></div><small id="sr-pixels-error" hidden>${tr('尺寸示例 2160x3840；总像素 921600–8294400，宽高比 1:16–16:1。')}</small>`;
    el('advanced').innerHTML = `<summary>${tr('高级参数')}</summary>
        <div class="sr-direction-row"><label>${tr('背景')}<select id="sr-background"></select></label><label>${tr('格式')}<select id="sr-format"></select></label></div>
        <label><input id="sr-watermark" type="checkbox">${tr('添加水印')}</label>
        <label><input id="sr-moderation" type="checkbox">${tr('提交前审核（可能额外计费）')}</label>`;
    const sizes = () => {
        const custom = options.ratio === 'custom';
        el('tier-label').hidden = custom;
        el('pixels-label').hidden = !custom;
        const m = /^(\d{1,5})\s*[x×X]\s*(\d{1,5})$/.exec(String(options.pixels).trim());
        const w = Number(m?.[1]), h = Number(m?.[2]);
        el('pixels-error').hidden = !custom || Boolean(m && w*h >= 921600 && w*h <= 8294400 && w/h >= 1/16 && w/h <= 16);
        if (options.background === 'transparent') options.format = 'png';
        el('format').value = options.format;
        el('format').disabled = options.background === 'transparent';
        const frame = custom ? options.pixels : `${options.ratio === 'auto' ? tr('自动画幅') : options.ratio} · ${options.tier}`;
        el('spec').textContent = [frame, options.format.toUpperCase(), options.background === 'transparent' && tr('透明'), options.watermark && tr('水印'), options.moderation && tr('审核可能另计费')].filter(Boolean).join(' · ');
    };
    for (const key of ['ratio','tier','pixels','background','format','watermark','moderation']) {
        const control = el(key);
        if (control.tagName === 'SELECT') {
            for (const option of document.querySelectorAll(`[data-advanced-output="${key}"] option`)) control.add(new Option(option.text, option.value));
        }
        if (control.type === 'checkbox') control.checked = options[key];
        else control.value = options[key];
        control.addEventListener(key === 'pixels' ? 'input' : 'change', () => {
            options[key] = control.type === 'checkbox' ? control.checked : control.value;
            sizes(); change();
        });
    }
    sizes();
    return {
        options,
        get valid() { return el('pixels-error').hidden; },
        get framing() { return el('spec').textContent; },
        get notes() { return cleanBrief(el('notes').value); },
        busy(value) {
            for (const control of dialog.querySelectorAll('#sr-output input,#sr-output select,#sr-supplement :is(input,select,textarea)')) control.disabled = value;
            el('format').disabled = value || options.background === 'transparent';
        },
    };
}

export function referenceHints(el, useImage, cover, allowStory = true, allowStoryOutfit = true) {
    if (!useImage) return '';
    const hints = [];
    if (!cover && el('face').checked) hints.push(tr('保持参考图中人物的面容、五官和发色一致'));
    // Clothing is handled by outfitLine with explicit image-to-person bindings.
    if (allowStory) hints.push(tr('动作、环境{0}随当前剧情变化', el('outfit').checked || !allowStoryOutfit ? '' : tr('和服装')));
    return hints.join(tr('；'));
}
