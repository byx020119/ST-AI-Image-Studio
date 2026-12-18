import { tr, variants } from './i18n.js';
import { briefDirection } from './brief.js';

// Local art direction is rendered into the editable prompt before confirmation.
const styles = {
    reference: [tr('参考图同款'), tr('沿用首张参考图的画风、笔触、上色与质感，不照搬构图')],
    cinema: [tr('电影写实'), tr('电影写实，真实材质与自然色彩，细腻的胶片层次')],
    classic: [tr('唯美国风'), tr('唯美国风，工笔勾线、淡彩层染，构图含蓄留白')],
    fantasy: [tr('仙侠玄幻'), tr('仙侠玄幻插画，云气流动，虚实相生，空间空灵深远')],
    paint: [tr('国漫厚涂'), tr('国漫厚涂，鲜明色块与细腻笔触塑造立体质感')],
    anime: [tr('日系动漫'), tr('日系动漫，清透线稿、柔和色彩与赛璐璐分层')],
    hybrid: [tr('半写实'), tr('半写实插画，比例自然，保留手绘质感与克制的艺术化细节')],
    ink: [tr('水墨丹青'), tr('水墨丹青，以墨色浓淡、枯湿笔触和宣纸留白表现空间')],
    custom: [tr('自定义'), ''],
};
const shots = {
    face: [tr('面部特写'), tr('面部特写，聚焦眼神与细微表情')],
    half: [tr('半身'), tr('半身构图，重点表现上半身姿态')],
    full: [tr('全身'), tr('全身入镜，从头到脚保留完整轮廓')],
    wide: [tr('远景'), tr('远景构图，突出环境尺度与空间层次')],
};
const views = {
    first: [tr('第一人称'), tr('第一人称主观视角，画面如亲眼所见，不画观察者全身')],
    third: [tr('第三人称'), tr('第三人称旁观视角，呈现主体与环境的关系')],
    high: [tr('俯视'), tr('从高处向下俯视')], low: [tr('仰视'), tr('低机位向上仰视')],
    side: [tr('侧面'), tr('从主体侧面取景')], back: [tr('背面'), tr('从主体背后取景，突出背影')],
};
const lights = {
    natural: [tr('自然光'), tr('柔和自然光，明暗过渡真实')], candle: [tr('暖色烛光'), tr('暖色烛光，局部微亮，柔和投影')],
    moon: [tr('清冷月光'), tr('清冷月光，银蓝色微光勾出轮廓')], rim: [tr('逆光'), tr('逆光构图，边缘透亮，主体层次清楚')],
    noir: [tr('电影暗调'), tr('电影暗调，低调布光，保留暗部细节')],
};
export const detailLabel = tr('画面细节：');

// Only discard the single generated footer when reusing an image; never parse free input.
export function sceneFromRepeat(text) {
    const start = Math.max(...['构图与画风（优先遵循）：','构图与画风（仅补充本次要求未指定的部分）：','画面细节：'].flatMap(variants).map(label => text.lastIndexOf('\n' + label)));
    return start > 0 && !text.slice(start + 1).includes('\n') ? text.slice(0, start) : text;
}

export function directionPanel(root, draft, storage, change, notes = () => '') {
    root.innerHTML = `
        <div class="sr-direction-row">
            <label>${tr('画风')}<select id="sr-style"></select></label>
            <label>${tr('光影')}<select id="sr-light"></select></label>
        </div>
        <div id="sr-custom-box" hidden>
            <textarea id="sr-custom" rows="2" maxlength="320" aria-label="${tr('自定义画风')}" placeholder="${tr('例如：复古彩铅，纸张颗粒，低饱和青灰色')}"></textarea>
            <div><small id="sr-custom-info"></small><button type="button" id="sr-save-style">${tr('保存画风')}</button></div>
        </div>
        <div id="sr-camera-panel">
            <div class="sr-direction-row"><label>${tr('景别')}<select id="sr-shot"></select></label><label>${tr('视角')}<select id="sr-view"></select></label></div>
            <select id="sr-subject" hidden aria-label="${tr('根据出场人物推算人数')}"></select>
            <div><small id="sr-camera-help" role="status">${tr('镜头仅本次生效')}</small><button type="button" id="sr-reset-camera">${tr('重置镜头')}</button></div>
        </div>`;
    const get = name => root.querySelector('#sr-' + name);
    const style = get('style'), custom = get('custom'), shot = get('shot'), view = get('view');
    const subject = get('subject'), light = get('light');
    const subjects = {
        character: [tr('单人'), tr('只画指定人物一人，其他人不入镜')],
        user: [tr('用户单人'), tr('只画用户{0}一人，不画对话角色', draft.userName ? tr('「') + draft.userName + tr('」') : '')],
        pair: [tr('双人互动'), tr('双人互动，突出彼此的动作和视线交流')],
        group: [tr('多人场景'), tr('多人同框，人物站位清晰，主次分明')],
        empty: [tr('纯环境'), tr('只描绘场景、物件与氛围，空镜，无人物或人影')],
    };
    const fields = [[style, styles], [shot, shots], [view, views], [subject, subjects], [light, lights]];
    for (const [select, choices] of fields) {
        select.add(new Option(tr('自动'), 'auto'));
        for (const [key, [label]] of Object.entries(choices)) select.add(new Option(label, key));
    }
    style.value = 'reference';
    // The avatar filename, not a mutable display name or a group selection, identifies a card.
    const key = draft.avatar ? 'aiImageStudio.art.v1:' + draft.avatar : null;
    const legacyKey = 'seedream.art.v1:' + draft.avatar;
    const info = get('custom-info');
    if (key) {
        try {
            const saved = JSON.parse(storage.getItem(key) ?? storage.getItem(legacyKey) ?? '{}');
            if (typeof saved.custom === 'string') custom.value = saved.custom.slice(0, 320);
            if (saved.style === 'auto' || (typeof saved.style === 'string' && Object.hasOwn(styles, saved.style) && (saved.style !== 'custom' || custom.value.trim()))) style.value = saved.style;
        } catch { /* Invalid preferences must not block the review. */ }
    }
    // A written POV should also determine which participant can appear on camera.
    function pointOfView() {
        if (view.value !== 'auto') return view.value;
        const asks = notes().split(/[，。；,;\n]|\.\s+|\s+but\s+/i).filter(t=>!/(?:不要|避免|禁止|不使用|不是|别用|\b(?:no|not|never|avoid|without|don't)\b)/i.test(t));
        const first = asks.some(t=>/第一(?:人称|视角)|我的视角|从我(?:的)?眼中|\b(?:first[- ]person|through my eyes|my point of view)\b/i.test(t) || (/\bPOV\b/i.test(t) && !/third[- ]person/i.test(t)));
        const third = asks.some(t=>/第三(?:人称|视角)|旁观者视角|\bthird[- ]person\b/i.test(t));
        return first === third ? 'auto' : first ? 'first' : 'third';
    }
    let previousBrief, suggested;
    function hint() {
        const value = notes();
        if (previousBrief !== value) { previousBrief = value; suggested = briefDirection(value); }
        return suggested;
    }
    const effectiveStyle = () => hint().style(style.value);
    function effectiveShot() {
        const value = hint().shot(shot.value);
        if ((subject.value === 'empty' && value !== 'wide') || (pointOfView() === 'back' && value === 'face')) return 'auto';
        return value;
    }
    const line = (hasImage, hasCast = false, scene = '') => {
        const parts = fields.map(([select, choices]) => {
            if (select === subject && (hasCast || subject.value === 'empty')) return '';
            const value = select === view ? pointOfView() : select === shot ? effectiveShot() : select === style ? effectiveStyle() : select.value;
            if (select === shot && choices[value] && scene.includes(choices[value][1].split(tr('，'))[0])) return '';
            if (select === view && value === 'first') return scene.includes(tr('第一人称')) ? '' : tr('第一人称视角');
            if (select === style && value === 'reference' && !hasImage) return '';
            if (select === style && value === 'custom') return custom.value.replace(/\s+/g, ' ').trim();
            return choices[value]?.[1];
        }).filter(Boolean);
        return parts.join(tr('；'));
    };
    const valid = () => style.value !== 'custom' || Boolean(custom.value.trim());
    let savedCustom = custom.value;
    // The wand sets a real, editable camera preset, not just a word in the draft.
    const portraitShot = ({ CHARACTER:'full', FACE:'face', USER:'full' })[draft.mode];
    let followPreset = Boolean(portraitShot), previousSubject;
    if (portraitShot) shot.value = portraitShot;
    if (draft.mode === 'BACKGROUND') subject.value = 'empty';
    const saved = draft.recipe?.direction;
    if (saved) {
        for (const [select, choices] of fields) {
            const value = saved[select.id];
            if (typeof value === 'string' && (value === 'auto' || Object.hasOwn(choices, value))) select.value = value;
        }
        if (style.value === 'custom' && typeof saved.custom === 'string') custom.value = saved.custom.slice(0,320);
    }
    const save = () => {
        if (!key || !valid() || !draft.valid()) return;
        // Switching to a preset does not erase an explicitly saved custom style.
        if (style.value === 'custom') savedCustom = custom.value.trim();
        if (style.value === 'reference' && !savedCustom) {
            storage.removeItem(key);
            storage.removeItem(legacyKey);
        }
        else storage.setItem(key, JSON.stringify({ style: style.value, custom: savedCustom }));
    };
    const refresh = source => {
        const empty = subject.value === 'empty';
        const help = get('camera-help');
        help.textContent = tr('镜头仅本次生效');
        if (empty && !['auto','wide'].includes(shot.value)) {
            shot.value = 'auto';
            help.textContent = tr('纯环境不适用人物景别，已改为自动。');
        }
        for (const option of shot.options) option.disabled = empty && !['wide','auto'].includes(option.value);
        if (view.value === 'back' && shot.value === 'face') {
            if (source === shot) { view.value = 'auto'; help.textContent = tr('面部特写与背面冲突，视角已改为自动。'); }
            else { shot.value = 'auto'; help.textContent = tr('背面看不到正脸，景别已改为自动。'); }
        }
        get('custom-box').hidden = style.value !== 'custom';
        get('save-style').hidden = !key;
        info.textContent = !valid() ? tr('请填写自定义画风') : key ? tr('仅保存到当前角色') : tr('未关联角色，仅本次使用');
        for (const [select] of fields) select.classList.toggle('sr-chosen', select.value !== 'auto');
        if (source === shot || (source === view && view.value === 'back' && portraitShot === 'face')) followPreset = false;
        if (source) change();
    };
    get('reset-camera').onclick = () => {
        for (const select of [shot,view,light]) select.value = 'auto';
        refresh(shot);
    };
    get('save-style').onclick = () => {
        if (!valid() || !draft.valid()) return;
        save();
        info.textContent = tr('已保存到当前角色');
    };
    for (const [select] of fields) select.onchange = () => refresh(select);
    custom.oninput = () => refresh(custom);
    refresh(null);
    return {
        line, valid, save,
        setSubject(value) { subject.value = value; refresh(subject); },
        setIntent(kind) {
            if (kind === 'custom') {
                previousSubject = subject.value;
                subject.value = 'auto';
            } else if (previousSubject !== undefined) {
                subject.value = previousSubject;
                previousSubject = undefined;
            }
            if (followPreset) shot.value = kind === 'portrait' ? portraitShot : 'auto';
            refresh(null);
        },
        get closeUp() { return effectiveShot() === 'face'; },
        get shotLabel() { return shots[effectiveShot()]?.[0] || tr('自动景别'); },
        get first() { return pointOfView() === 'first'; },
        describe(hasImage) {
            const label = control => control.selectedOptions[0]?.textContent || tr('自动');
            const art = effectiveStyle(), crop = effectiveShot();
            return { 画风: art === 'reference' && !hasImage ? tr('自动（无参考图）') : art === 'custom' ? custom.value.trim() : styles[art]?.[0] || tr('自动'),
                景别: shots[crop]?.[0] || tr('自动'), 视角: views[pointOfView()]?.[0] || label(view), 主体: label(subject), 光影: label(light),
                取景规则: [shots[crop]?.[1],views[pointOfView()]?.[1],lights[light.value]?.[1]].filter(Boolean).join(tr('；')) };
        },
        snapshot() {
            const values = Object.fromEntries(fields.map(([select]) => [select.id, select.value]));
            if (style.value === 'custom') values.custom = custom.value.trim();
            return values;
        },
        get matchesReference() { return effectiveStyle() === 'reference'; },
        get omitCover() { return ['user', 'empty'].includes(subject.value); },
        get subject() { return subject.value; },
        get overridesShot() { return effectiveShot() !== 'auto' || view.value === 'back'; },
        setBusy(busy) {
            for (const control of root.querySelectorAll('select,button,textarea')) control.disabled = busy;
            get('save-style').disabled = busy || !valid();
        },
    };
}
