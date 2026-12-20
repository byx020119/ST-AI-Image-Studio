import { english, tr } from './i18n.js';
import { isGenerating } from '/script.js';
import { preview as coverPreview } from './browser-media.js';
import { generate, hasImageKey } from './browser-service.js';
import { localNotice } from './local-images.js';
import { createGenerationParameters } from '/scripts/openai.js';
import { getBase64Async } from '/scripts/utils.js';
import { getVisualLore } from './lore.js';
import { storyChoices, withoutChoices, intentRules, scenePanel } from './scene.js';
import { directionPanel, sceneFromRepeat, detailLabel } from './camera.js';
import { cleanBrief, keepBrief, stripBrief } from './brief.js';
import { personPicker } from './cast.js';
import { chooseGallery, manualRefs, setManualRefs } from './gallery-picker.js';
import { planPanel, composition, describePlan } from './plan.js';
import { directorPrompt, directorResult, previewSummary, reviewHint, wandPlan } from './director.js';
import { illustrationBody, isIllustrationOnly } from './messages.js';
import { describeFigure, figureFromText, figureLimit } from './body-details.js';
import { previousImage, isPending, clearPending, referenceRequest } from './image-actions.js';
import { studioPanel, referenceHints, portraitUpload } from './draw-settings.js';
import { imagePanel, editMessages } from './redraw.js';
import { outfitLine, outfitPanel } from './outfit.js';
import { describe } from './vision.js';
import { fixedPanel, editedTail, linkedInstruction } from './prompt-presets.js';

// Keep the user-visible text separate from hidden message metadata and generated HTML.
export function visualText(value) {
    const clean = String(value ?? '')
        .replace(/<!--[\s\S]*?(?:-->|$)/g, '')
        .replace(/```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)/g, '')
        .replace(/<(think|thinking|reasoning|analysis|cot|specialized_process|updatevariable|variableupdate|update|initvar|jsonpatch|status[_-]?(?:block|panel|bar)?|stat_data|状态栏|details|style|script|iframe|table|svg|tool_call|tool_response|status_current_variable|options|choices|action_options|tableEdit|summary)(?:\s[^>]*)?>[\s\S]*?(?:<\/\1\s*>|$)/gi, '');
    const body = [...clean.matchAll(/<(maintext|main_text|正文|story|narrative|content)(?:\s[^>]*)?>([\s\S]*?)<\/\1\s*>/gi)].map(x=>x[2]);
    return withoutChoices(body.join('\n').trim() || clean)
        .replace(/<\/?(?:p|div|br|li|section)\b[^>]*>/gi,'\n')
        .replace(/<[^>]+>|\{\{[\s\S]*?\}\}|!\[[^\]]*\]\([^)]*\)|(?:https?:\/\/|data:image\/)\S+/gi, '')
        .replace(/\r/g, '').replace(/[\t ]+/g, ' ').replace(/\n{2,}/g, '\n').trim();
}

function scene(message) {
    const text = visualText(illustrationBody(message));
    const focus = text.match(/^\s*(?:【(?:此刻|此刻身影|画面|当前画面|场景描写)】|\[(?:current scene|scene|now|visual)\]:?)\s*([^\n]+)/im)?.[1];
    return (focus || text).slice(-1400);
}

const modes = {
    CHARACTER: tr('人物全身像'), FACE: tr('人物面部特写'), USER: tr('我的形象'), BACKGROUND: tr('环境空镜，不画人物'),
    SCENARIO: tr('近期剧情中的一个画面'), NOW: tr('最新画面'), RAW_LAST: tr('末条消息原文（已清理）'),
    FREE: tr('手写提示词'), MESSAGE: tr('本条消息'), REPEAT: tr('沿用上次提示词'),
};

export function createImageDraft(ctx, mode, text, prefix, target, sourceAvatar) {
    mode = mode.replace('_MULTIMODAL', '').replace('FREE_EXTENDED', 'FREE');
    const manual = mode === 'FREE' || mode === 'REPEAT';
    const chat = ctx.chat;
    const eligible = m => m && !m.is_system && !isIllustrationOnly(m) && !m.extra?.tool_invocations && !(m.extra?.media?.length && !m.extra?.inline_image);
    const rolePortrait = ['CHARACTER','FACE'].includes(mode);
    const message = target || (manual ? null : chat.findLast(m=>eligible(m) && !(ctx.groupId && rolePortrait && m.is_user)));
    const end = message ? chat.indexOf(message) + 1 : 0;
    // Never assume the currently highlighted group member wrote this message.
    const owner = current => current.groupId
        ? ((message?.original_avatar || sourceAvatar) && !message?.is_user ? current.characters.find(c=>c?.avatar === (message?.original_avatar || sourceAvatar)) : null)
        : current.characters[current.characterId];
    const character = owner(ctx);
    const name = visualText(character?.name || (ctx.groupId ? message?.name : ctx.name2) || '').slice(0,90);
    const user = mode === 'USER';
    const profile = visualText(user ? ctx.powerUserSettings?.persona_description : character?.description || character?.data?.description).slice(0, 650);
    const look = visualText(prefix).slice(0, 450);
    const scenario = visualText(character?.scenario || character?.data?.scenario).slice(0,320);
    const floor = mode === 'REPEAT' ? chat.slice(0,end).reverse().find(eligible) : message;
    const floorId = chat.indexOf(floor), floorSwipe = floor?.swipe_id, floorBody = floor?.mes;
    const pose = scene(floor);
    const title = modes[mode] || modes.NOW;
    const portrait = ['CHARACTER', 'USER', 'FACE'].includes(mode);
    const background = mode === 'BACKGROUND';
    const history = chat.slice(0,end).filter(eligible);
    const summary = mode === 'SCENARIO' ? visualText(history.findLast(m=>typeof m.extra?.memory === 'string' && m.extra.memory.trim())?.extra.memory).slice(-800) : '';
    const excerpts = history.slice(mode === 'SCENARIO' ? -8 : mode === 'NOW' ? -1 : -4)
        .map(m => {
            const line = visualText(illustrationBody(m)).slice(-500);
            return line && tr('{0}·{1}：{2}', m === floor ? tr('本层') : tr('前文'), m.is_user ? tr('用户行动') : tr('叙事'), line);
        }).filter(Boolean);
    const recent = excerpts.join('\n').slice(mode === 'SCENARIO' ? -4100 : -2100);
    // Capture one scene before any cast, appearance basis or reference is selected.
    // Keep the lead-in to a short 【此刻】 as well as the marker itself.
    const current = visualText(illustrationBody(floor)).slice(-2100);
    const plot = {
        前文: excerpts.filter(line => line.startsWith(tr('前文'))),
        本层: current || pose,
        本层类型: floor?.is_user ? tr('用户已执行的行动') : tr('叙事与回应'),
        本层画面: pose && !current.includes(pose) ? pose : undefined,
    };
    const choices = mode !== 'FREE' && !user && !background && mode !== 'RAW_LAST' ? storyChoices(floor) : [];
    const portraitTitle = tr('单人肖像');
    const portraitInfo = [user ? ctx.name1 : name, !user && look, profile].filter(Boolean).join(tr('。'));
    const moment = background ? pose || scenario : [!user && look, pose || scenario || name].filter(Boolean).join(tr('。'));
    let prompt;
    if (manual) prompt = mode === 'REPEAT' ? sceneFromRepeat(text.trim()) : text.trim();
    else if (mode === 'RAW_LAST') prompt = visualText(illustrationBody(message)).slice(-2400);
    else if (portrait) prompt = [title,portraitInfo].filter(Boolean).join(tr('。'));
    else if (background) prompt = [title, scenario || pose].filter(Boolean).join(tr('。'));
    else prompt = moment;
    const context = mode === 'FREE' || mode === 'RAW_LAST' ? '' : [
        !background && (user ? ctx.name1 : name), !background && !user && look,
        !background && profile, !user && mode !== 'NOW' && scenario,
    ].filter(Boolean).join('\n');
    const id = ctx.getCurrentChatId(), group = ctx.groupId, avatar = character?.avatar, swipe = message?.swipe_id, body = message?.mes;
    const valid = () => {
        const current = SillyTavern.getContext();
        return current.getCurrentChatId() === id && current.groupId === group && owner(current)?.avatar === avatar
            && (!floor || (current.chat[floorId] === floor && floor.swipe_id === floorSwipe && floor.mes === floorBody))
            && (!message || (current.chat[end - 1] === message && message.swipe_id === swipe && message.mes === body));
    };
    const cover = typeof avatar === 'string' && /\.png$/i.test(avatar) && !user && !background ? avatar : null;
    const autoCover = Boolean(cover && !['FREE','RAW_LAST'].includes(mode) && !(target?.is_user));
    const lore = async () => {
        const catalogOnly = mode === 'FREE' || user || mode === 'RAW_LAST' || background;
        const info = await getVisualLore(ctx, floor, background ? 'BACKGROUND' : catalogOnly || mode === 'REPEAT' ? 'MESSAGE' : mode, visualText(illustrationBody(floor)).slice(-2000), character);
        return catalogOnly && !background ? { getCast:info?.getCast, forPerson:info?.forPerson } : info;
    };
    const userName = visualText(ctx.name1).slice(0, 90);
    return { title, prompt, context, valid, cover, autoCover, lore, avatar, name, userName, summary,
        profile: rolePortrait ? [look,profile].filter(Boolean).join(tr('。')) : profile,
        focus: rolePortrait ? pose : '',
        choices, moment, pose, portraitInfo, portraitTitle, recent, excerpts, plot,
        actionValid: () => !choices.length || JSON.stringify(storyChoices(floor)) === JSON.stringify(choices),
        mode, end: target ? end : 0, original: prompt, scenery: scenario || pose,
        story: mode === 'REPEAT' ? scene(eligible(target) ? target : chat.slice(0,end).reverse().find(eligible)).slice(-500) : '' };
}

// Keys here describe only the extension's own director payload. Recipes and input text keep their original representation.
const directorLabels = {
    联动预设:'Linked presets', 绘图方案:'Image plan', 身材设定:'Body details', 行动者:'Actor', 草稿:'Draft', 参考资料:'Source material', 本幕剧情:'Scene context', 本次画面要求:'Image requirements',
    前文:'Earlier turns', 本层:'Current turn', 本层类型:'Turn type', 本层画面:'Current visual', 用途:'Purpose', 取材规则:'Scope', 故事摘要:'Summary',
    画幅:'Aspect ratio', 镜头:'Camera', 人物:'Cast', 人物与视角:'Cast and POV', 可补全形象:'Appearance to infer', 参考图用途:'Reference use',
    服饰依据:'Outfit references', 服饰描述:'Visible clothing', 锁定参考面容:'Match reference face', 原图跟随剧情:'Follow original scene', 形象依据:'Appearance source', 仅指定人物:'Only listed people',
    参考图数量:'Reference count', 参考来源:'Reference source', 资料来源:'Sources', 剧情楼层数:'Turns', 锁定服饰:'Match clothing', 跟随剧情:'Follow story',
    推进动作:'Chosen action', 姓名:'Name', 身份:'Role', 视点人物:'POV character', 参考图:'Reference', 锁定面容:'Match face', 锁定身材:'Match build',
    画风:'Style', 景别:'Framing', 视角:'Viewpoint', 主体:'Subject', 光影:'Lighting', 取景规则:'Framing rules',
};
function directorJSON(data) {
    return JSON.stringify(data, english ? (_, value) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
        return Object.fromEntries(Object.entries(value).map(([k,v]) => [Object.hasOwn(directorLabels,k) ? directorLabels[k] : k,v]));
    } : null);
}

async function rewrite(ctx, draft, prompt, signal, direction, rethink, linked) {
    if (ctx.mainApi !== 'openai' || !ctx.getChatCompletionModel() || ctx.onlineStatus === 'no_connection') throw Error(tr('请先连接聊天补全模型，或直接手动编辑。'));
    if (isGenerating()) throw Error(tr('请等角色回复结束后再提炼。'));
    const { 补充要求:brief, ...plan } = draft.editImage ? { 补充要求:prompt } : direction.plan;
    const settings = { ...ctx.chatCompletionSettings, stream_openai: false, function_calling: false, request_images: false,
        enable_web_search: false, show_thoughts: false, n: 1, openai_max_tokens: linked.length || brief?.length > 160 ? 1200 : 650, temp_openai: brief ? (rethink ? 0.45 : 0.3) : 0.55,
        top_p_openai: 0.9, bias_preset_selected: '', freq_pen_openai: 0, pres_pen_openai: 0 };
    const messages = draft.editImage ? editMessages(prompt,linked) : [
        { role:'system', content:[directorPrompt(direction.plan, intentRules[direction.kind], rethink, false), linked.length && linkedInstruction()].filter(Boolean).join('\n') },
        // Keep the authoritative brief last and outside the background materials.
        { role:'user', content:directorJSON({ 绘图方案:plan, 身材设定:direction.figure || undefined,
            行动者:plan.推进动作 ? draft.userName : undefined, 草稿:brief && cleanBrief(prompt) === brief ? '' : prompt,
            参考资料:direction.context, 本幕剧情:direction.plot, 联动预设:linked.length ? linked : undefined, 本次画面要求:brief }) },
    ];
    const { generate_data: payload } = await createGenerationParameters(settings, ctx.getChatCompletionModel(settings), 'quiet', messages);
    for (const key of ['stop','logprobs','top_logprobs','tools','tool_choice']) delete payload[key];
    if (signal.aborted || !draft.valid()) return '';
    const result = await ctx.ChatCompletionService.sendRequest(payload, true, signal);
    const output = typeof result?.content === 'string' && visualText(result.content);
    const parsed = directorResult(output || '');
    if (!parsed.text || parsed.text.length > 1800 || /^(?:\/|\{|\[)/.test(parsed.text)) throw Error(tr('没有得到合适的画面描述，可手动编辑或重试。'));
    return parsed;
}

let active = null;
export function reviewBusy() { return active !== null; }

const identityHint = tr('参考图中人物的五官、脸型和发色保持一致，动作、服饰、背景与构图按下文描绘。');
const withoutHint = text => text.startsWith(identityHint) ? text.slice(identityHint.length).trimStart() : text;

// Previews use only local files and native account media. No paid call until an explicit gesture.
export async function reviewImage(draft, signal) {
    if (active || signal.aborted || !draft.valid()) return null;
    const ctx = SillyTavern.getContext(), s = ctx.extensionSettings.aiImageStudio;
    const defaults = { ratio: s.apimart_ratio, tier: s.apimart_tier, pixels: s.apimart_pixels, format: s.apimart_background === 'transparent' ? 'png' : s.apimart_format, background: s.apimart_background, watermark: s.apimart_watermark, moderation: s.apimart_moderation };
    const dialog = document.createElement('dialog');
    dialog.id = 'ais-review';
    dialog.setAttribute('aria-labelledby', 'sr-heading');
    dialog.innerHTML = `<header><strong id="sr-heading"></strong><span id="sr-kind"></span></header>
        <p id="sr-spec"></p>
        <section id="sr-config">
        <small id="sr-history" hidden></small><div id="sr-intent" hidden></div>
        <div id="sr-plan-area"></div>
        <div id="sr-source">
            <img hidden id="sr-thumb" alt="${tr('本次参考图')}">
            <div id="sr-source-info">
                <select id="sr-reference" aria-label="${tr('参考图来源')}" hidden></select>
                <label id="sr-cover-label"><input type="checkbox" id="sr-cover">${tr('参考角色卡封面')}</label>
                <div id="sr-ref-strip" hidden></div>
                <div id="sr-refs" aria-live="polite"></div>
            </div>
            <div id="sr-ref-buttons"><button type="button" id="sr-gallery">${tr('图库')}</button><button type="button" id="sr-pick">${tr('上传')}</button>
            <button type="button" id="sr-clear" hidden aria-label="${tr('清除手动参考图')}">${tr('清除')}</button></div>
        </div>
        <label id="sr-mix-label" hidden><input id="sr-mix" type="checkbox"><span id="sr-mix-text"></span></label>
        <div id="sr-supplement"></div>
        <details id="sr-fixed" hidden></details>
        <details id="sr-more"><summary>${tr('更多设置')}</summary>
        <div id="sr-direction"></div><div id="sr-output"></div>
        <small id="sr-style-note" hidden>${tr('未使用参考图，本次不限定画风。')}</small>
        <details id="sr-fine"><summary>${tr('人物与参考图设置')}</summary>
        <div id="sr-consistency" hidden>
            <label><input id="sr-face" type="checkbox">${tr('锁定面容')}</label>
            <label for="sr-figure"><input id="sr-figure" type="checkbox">${tr('锁定身材')}</label>
            <label><input id="sr-outfit" type="checkbox">${tr('锁定服饰')}</label>
        </div>
        <div id="sr-outfit-box" hidden></div>
        <div id="sr-manage" hidden><button id="sr-pin" type="button" hidden>${tr('存为角色专属图')}</button><button id="sr-forget" type="button" hidden>${tr('移除专属图')}</button></div>
        <details id="sr-figure-box" hidden><summary>${tr('核对身材设定')} <span id="sr-figure-source"></span></summary>
            <textarea id="sr-figure-text" rows="2" maxlength="${figureLimit}" aria-label="${tr('本次身材设定')}" placeholder="${tr('可补充身高、体型和身材比例；没有设定时留空即可')}"></textarea>
        </details>
        </details><details id="sr-advanced"></details></details>
        </section>
        <section id="sr-preview" hidden>
        <div id="sr-summary"></div><small id="sr-hint" role="status"></small>
        <label for="sr-text">${tr('最终绘图提示词（可编辑）')} <small id="sr-count"></small></label>
        <textarea id="sr-text" spellcheck="false" maxlength="32000" placeholder="${tr('写下想画的画面…')}"></textarea>
        <div class="sr-tools"><button type="button" id="sr-back">${tr('返回调整')}</button><button type="button" id="sr-rethink">${tr('重新构思')}</button><button type="button" id="sr-undo" disabled>${tr('撤销')}</button></div>
        </section>
        <small id="sr-lore" hidden></small><div id="sr-audit-area"></div>
        <small id="sr-notice"></small><div id="sr-status" role="status"></div>
        <footer><button type="button" id="sr-cancel">${tr('取消')}</button>
        <div id="sr-start"><button type="button" id="sr-ai"></button><button type="button" id="sr-direct"></button></div>
        <button type="button" id="sr-confirm" hidden disabled>${tr('确认生成 · 1 张')}</button></footer>`;
    const el = id => dialog.querySelector('#sr-' + id);
    planPanel(el);
    const field = el('text'), pay = el('confirm'), ai = el('ai'), undo = el('undo');
    const edit = Boolean(draft.editImage), imageAction = draft.imageAction;
    let updateImage;
    if (edit) dialog.classList.add('sr-edit');
    el('fine').querySelector('summary').after(el('identity'));
    el('audit').append(el('lore'));
    const repeat = draft.mode === 'REPEAT' || imageAction === 'repeat';
    ai.textContent = edit ? tr('AI 优化要求') : tr('AI 构思');
    el('direct').textContent = edit ? tr('按要求修改') : repeat ? tr('按要求重绘') : tr('直接编辑提示词');
    pay.textContent = edit ? tr('确认修改 · 1 张') : repeat ? tr('确认重绘 · 1 张') : tr('确认生成 · 1 张');
    dialog.querySelector('footer').prepend(el('stale'));
    el('heading').tabIndex = -1;
    el('heading').setAttribute('autofocus', '');
    const input = document.getElementById('ais-refs');
    const anchor = document.createComment('Studio reference picker');
    const thumb = el('thumb'), cover = el('cover');
    let preview, previewRequest, lore, referenceError = false;
    const previewURLs = [];
    const releasePreviews = () => { for (const url of previewURLs.splice(0)) URL.revokeObjectURL(url); };
    function thumbnailFor(file) {
        if (file.reference) return file.thumbnail;
        const url = URL.createObjectURL(file);
        previewURLs.push(url);
        return url;
    }
    const studio = studioPanel(dialog, defaults, draft, () => update());
    const fixed = imageAction === 'repeat' ? null : fixedPanel(el('fixed'), ctx, draft.valid, () => update());
    el('fixed').hidden = !fixed;
    // A redraw starts with its own output image. A previous recipe describes
    // its inputs, not the picture the user has just selected to work on.
    const options = studio.options, last = imageAction ? draft.sourceImage : previousImage(ctx, draft);
    const explicit = Boolean(imageAction || isPending(last));
    let pickedHere = false;
    const source = el('reference'), mix = el('mix');
    const refName = mode => ({image:draft.editImage ? tr('修改底图') : tr('所选插画'),cover:tr('角色卡封面'),portrait:tr('专属图'),manual:job.refs.some(x=>x.reference) ? (job.refs.every(x=>x.reference) ? tr('图库') : tr('图库与上传')) : tr('手动上传')})[mode] || tr('无');
    let profile, profileError = false, saving = false, lastPreview;
    let choice = 'none', local = false, omitted = false, autoBody, lastMode;
    const profileAvatar = !edit && !['USER','BACKGROUND'].includes(draft.mode) && /\.png$/i.test(draft.avatar) ? draft.avatar : null;
    const sessions = new Map();
    const intent = imageAction ? { kind:imageAction, key:imageAction } : scenePanel(el, draft, switchScene);
    let session = intent.key, picker;
    const solo = () => picker?.name || '';
    const omitDefault = () => picker ? picker.omit : direction.omitCover;
    const direction = imageAction ? null : directionPanel(el('direction'), draft, ctx.accountStorage, () => picker?.refresh(false), () => studio.notes);
    omitted = direction?.omitCover || false;
    const hasImage = () => Boolean(local || cover.checked || job.refs.length);
    const people = () => !picker?.autoEmpty && direction.subject !== 'empty' && !(draft.mode === 'BACKGROUND' && direction.subject === 'auto');
    const outfitRequested = () => !imageAction && el('outfit').checked && hasImage() && people();
    const many = () => Boolean(picker?.multiple);
    const named = () => Boolean(solo() || many());
    const keep = () => intent.kind === 'keep';
    const portraitMode = () => intent.kind === 'portrait' && people();
    const free = () => intent.kind === 'custom';
    const follow = () => people() && intent.followsStory;
    const originalScene = () => keep() && follow() ? momentText(draft.story) : '';
    const unbound = () => named() && !picker.members.some(m=>m.ref) && !draft.editImage;
    let focusedLore, focusText = '';
    const activeLore = () => {
        if (free()) return null;
        if (named()) return picker.data;
        const raw = (intent.kind === 'advance' && focusedLore) || lore;
        const data = outfitRequested() && raw?.withoutOutfit ? raw.withoutOutfit() : raw;
        if (keep() && !follow() && (!picker || picker.snapshot().basis === 'auto')) return null;
        if (picker?.unnamedPortrait) return null;
        if (picker?.basis === 'card') return data?.getOriginal?.() || data?.getPortrait?.();
        if (['ref','custom'].includes(picker?.basis)) return {environment:data?.environment, dynamic:portraitMode() ? '' : data?.environment, location:portraitMode() ? '' : data?.location};
        return data;
    };
    function focusAction() {
        if (focusText === intent.action) return;
        focusText = intent.action;
        focusedLore = null;
        if (focusText && lore?.forAction) {
            try { focusedLore = lore.forAction(focusText); } catch { /* Fall back to the current scene. */ }
        }
        figureScope = undefined;
    }
    const action = () => intent.action || (keep() && !draft.editImage && (draft.previousAction || draft.recipe?.action)) || '';
    const entry = () => wandPlan(draft.mode, intent.kind, direction.shotLabel, people(), picker?.members || []);
    const kindTitle = () => entry()?.title || ({ portrait: tr('人物设定图'), current: tr('当前剧情插画'), advance: tr('剧情推进插画'), custom: tr('自定义绘图') })[intent.kind] || draft.title;
    const figureInput = el('figure-text');
    const figureLock = el('figure');
    figureLock.checked = draft.recipe?.lockFigure !== false;
    let figureScope;
    const edits = new Map();
    function syncFigure() {
        const user = !solo() && (direction.subject === 'user' || (draft.mode === 'USER' && direction.subject === 'auto'));
        const scope = !people() ? 'empty' : user ? 'user' : portraitMode() ? 'portrait' : direction.subject === 'character' ? 'single' : 'scene';
        const editKey = JSON.stringify([scope, intent.key, picker?.basis, picker?.members.map(x=>[x.name,x.figure])]);
        if (editKey !== figureScope) {
            figureScope = editKey;
            const prev = draft.previousFigure ?? draft.recipe?.figure;
            const reuse = keep() && (!solo() || solo() === draft.recipe?.person) && typeof prev === 'string' && prev && (picker?.basis === 'keep' || picker?.basisLabel === draft.previousRecipe?.basisLabel) && direction.subject === (draft.recipe?.direction?.['sr-subject'] || 'auto') && (!many() || JSON.stringify(picker.snapshot().members.map(x=>[x.name,x.figure])) === JSON.stringify(draft.previousRecipe?.cast?.members?.map(x=>[x.name,x.figure])));
            const rows = (activeLore()?.figures || []).slice(0,scope === 'single' ? 1 : 8);
            // Allow room for all eight people, their names and separators.
            const limit = many() || rows.length > 1 ? 8 * (figureLimit + 40) : figureLimit + 40;
            let value = '', source = '';
            if (people() && reuse) {
                value = prev.slice(0,limit);
                source = tr('上次绘图');
            } else if (user) {
                value = describeFigure(figureFromText(ctx.powerUserSettings?.persona_description));
                source = tr('用户身份');
            } else if (people()) {
                value = rows.map(row => tr('{0}：{1}', row.name, row.text)).join(tr('；')).slice(0,limit);
                source = [...new Set(rows.flatMap(row=>row.source.split(' · ')))].join(' · ');
            }
            figureInput.maxLength = limit;
            figureInput.value = edits.get(editKey) ?? value;
            el('figure-source').textContent = edits.has(editKey) ? tr('· 手动') : value ? '· ' + source : '';
        }
        el('consistency').hidden = !people();
        el('consistency').classList.toggle('sr-text-only', !hasImage());
        el('face').closest('label').hidden = many() || unbound();
        figureLock.closest('label').hidden = many();
        el('figure-box').hidden = el('consistency').hidden || !figureEnabled();
        if (direction.closeUp) figureLock.closest('label').hidden = true;
    }
    const figureEnabled = () => !direction.closeUp && (many() ? picker.members.some(p=>p.figure) : figureLock.checked);
    const locked = () => people() && !el('consistency').hidden && figureEnabled() && (hasImage() || Boolean(figureInput.value.trim()));
    const figure = () => locked() ? figureInput.value.replace(/\s+/g, ' ').trim() : '';
    const briefInBody = () => field.value.includes(studio.notes) || (resultInfo?.covered && resultInfo.brief === studio.notes);
    const requirements = () => {
        const fromAI = accepted !== null && accepted === signature() && !!resultInfo;
        const lock = referenceHints(el, hasImage() && people(), named() || !!job.appendLocal, false);
        const moment = originalScene();
        const story = !fromAI && moment && !field.value.includes(moment) ? tr('原图所在楼层的剧情（动作和环境优先于旧提示词）：') + moment.replace(/\s+/g, ' ') : '';
        const build = !locked() ? '' : figure() ? `${figure()}${hasImage() && !named() ? tr('，其余比例参照原图') : ''}`
            : hasImage() && !named() ? tr('保持参考图中人物的体型和身体比例') : '';
        const next = action() && !field.value.includes(action()) ? tr('下一幕只表现{0}{1}', solo() ? tr('指定人物的动作或反应，其他人留在画外：') : tr('：'), action()) : '';
        const framing = framingPlan();
        const only = fromAI ? framing.compact : framing.text;
        const attached = job.appendLocal && tr('图{0}为{1}{2}', job.appendLocal, refName(choice), draft.editImage?tr('，修改以此图为底图，手动图仅作人物参考'):'');
        const notes = (!free() || refined) && !briefInBody() && studio.notes ? (edit ? tr('以底图为准，保留未指定部分，按要求修改：') : repeat ? tr('本次重绘要求（与旧描述冲突时以此为准）：') : tr('画面要求：')) + studio.notes : '';
        const parts = [direction.line(hasImage(), named(), field.value), only, attached, lock, outfitLine(wardrobe.rows()), build, story, next, notes]
            .filter(part => part && !field.value.includes(part));
        return parts.length ? detailLabel + parts.join(tr('；')) : '';
    };
    const framingPlan = () => composition(direction,picker,hasImage(),people(),el('face').checked,figureLock.checked,outfitRequested());
    // The visible textarea is authoritative. Assemble once on entry, never on
    // input, reference preview completion, timer ticks or paid submission.
    let suffix = '', tail = '', initialFinal = '', manualFinal = null, priorFinal = null;
    const mainText = () => reviewing && tail ? field.value.slice(0, -tail.length) : field.value;
    const prose = () => {
        const main = mainText();
        return reviewing && suffix && main.endsWith(suffix) ? main.slice(0, -suffix.length) : main;
    };
    function showFinal() {
        const literal = fixed.value();
        if (manualFinal && manualFinal.key === signature() && manualFinal.body === field.value) {
            field.value = manualFinal.main;
            suffix = manualFinal.suffix;
        } else {
            manualFinal = null;
            const detail = requirements();
            suffix = detail && field.value.trim() ? '\n' + detail : '';
            field.value = field.value.trim() + suffix;
        }
        // Only linked selections invalidate an AI draft. Literal blocks stay editable.
        tail = manualFinal?.literal === literal ? manualFinal.tail : (literal && field.value ? '\n\n' : '') + literal;
        field.value += tail;
        initialFinal = field.value;
        field.scrollTop = 0;
    }
    let accepted = null, priorSignature = null, refRevision = 0;
    let resultInfo = null, priorInfo = null, reviewing = false, payReady = false, reviewTimer;
    const signature = () => JSON.stringify([intent.key,action(),direction.snapshot(),picker?.snapshot(),lastMode,job.appendLocal,refRevision,options,studio.notes,el('face').checked,figureEnabled(),figure(),wardrobe.rows(),follow(),fixed.linked()]);
    const linkChanged = () => accepted !== null && (resultInfo?.linked ?? '[]') !== JSON.stringify(fixed.linked());
    function draftInput() {
        if (linkChanged()) return autoBody ?? '';
        if (accepted !== null && accepted !== signature() && refined && autoBody) return autoBody;
        return prose();
    }
    function plan() {
        const f = framingPlan(), data = activeLore();
        const info = people() ? [data?.featureLabel,data?.label,figure() && el('figure-source').textContent.replace(/^· /,'')] : [data?.environment && data?.label];
        const missing = !people() || edit || free() ? [] : named() ? picker.missingLook : !hasImage() && !data?.features && !data?.hasLook && !picker?.custom ? [tr('画中人物')] : [];
        for (const m of f.members) if (!m.参考图 || m.参考图===tr('未绑定')) {
            if (!figure() || !figure().includes(m.姓名)) m.锁定身材=false;
        }
        const source = entry(), outfits = wardrobe.rows();
        return { 用途:kindTitle(), 取材规则:source?.rule, 故事摘要:source?.summary && follow() && draft.summary ? draft.summary : undefined,
            画幅:studio.framing, 镜头:f.camera, 人物:f.members, 人物与视角:f.text,
            可补全形象:missing, 参考图用途:job.appendLocal ? tr('图{0}为{1}', job.appendLocal, refName(choice)) : undefined,
            锁定参考面容:people() && hasImage() && !named() && el('face').checked,
            原图跟随剧情:originalScene() || undefined,
            形象依据:people() ? picker?.basisLabel : tr('环境空镜'), 仅指定人物:named() && picker.exact,
            参考图数量:job.appendLocal || job.refs.length || Number(hasImage()), 参考来源:refName(lastMode) + (job.appendLocal ? ' + '+refName(choice) : ''),
            资料来源:[...new Set(info.filter(Boolean).flatMap(s=>s.split(' · ')))].join(' · '),
            剧情楼层数:draft.mode==='RAW_LAST' ? Number(!!draft.original) : follow() ? draft.excerpts.length : 0,
            锁定服饰:!!outfits.length, 服饰依据:outfits.length ? outfits : undefined, 跟随剧情:follow(),
            推进动作:action() || undefined, 补充要求:studio.notes || undefined };
    }
    const { provider, model } = draft.target.request;
    // Checkpoint names may contain local paths. Do not copy host settings into chat.
    const generator = draft.target.local ? { provider } : { provider, model };
    const job = { target: draft.target.request, refs: [], options, draft, release: () => { if (active === job) active = null; } };
    active = job;
    let editing = null, prior = null, approved = false, armed = false, refined = false;
    const close = () => { if (dialog.open) dialog.close(); };
    const changed = () => { if (!draft.valid()) close(); };
    function page(previewing) {
        if (imageAction) field.scrollTop = 0;
        else if (previewing) showFinal();
        else if (reviewing) {
            field.value = prose();
            suffix = tail = '';
        }
        reviewing=previewing;
        payReady=false;
        clearTimeout(reviewTimer);
        if (reviewing) reviewTimer=setTimeout(()=>{ payReady=true; update(); },480);
        el('audit').open=false;
        dialog.scrollTop=0;
        dialog.querySelector(':focus')?.blur();
        update();
    }
    const refCount = () => job.appendLocal || job.refs.length || Number(hasImage());
    const wardrobe = imageAction ? null : outfitPanel(el('outfit-box'), () => {
        const images = job.refs.map(file => file.reference || file);
        if (job.reference) images.push(job.reference);
        else if (job.cover) images.push({ ...job.cover, kind:'cover' });
        return { count:outfitRequested() ? refCount() : 0, members:picker?.members || [], images, scope:free(), revision:refRevision };
    }, (image, same) => describe(image, () => same() && dialog.open && draft.valid(), true), () => update());
    const update = () => {
        const busy = Boolean(editing || saving);
        const count = refCount(), tooMany = count > draft.target.maxRefs;
        const localInfo = draft.target.local && !tooMany && localNotice(draft.target, count, imageAction && job.appendLocal ? count - 1 : 0, imageAction);
        const missingOutfit = outfitRequested() && !wardrobe.rows().length;
        const waiting = missingOutfit || tooMany || Boolean(localInfo?.error) || ((cover.checked || job.appendLocal && choice==='cover') && !job.cover) || (local && !job.reference);
        const usesImage = hasImage();
        const modelNote = missingOutfit ? tr('锁定服饰需要对应图号。请先为人物绑定参考图，或取消锁定服饰。') :
            tooMany && provider === 'webui' ? tr('请在模型设置中为每张附加图配置一个 ControlNet 单元。') :
            tooMany && provider === 'comfy' ? tr('没有匹配 {0} 张图的工作流。请调整数量或导入对应工作流。', count) :
            tooMany ? tr('当前模型最多支持 {0} 张参考图，请减少后再提交。', draft.target.maxRefs) :
            draft.target.publicRefs && usesImage ? tr('需上传参考图至 APIMart 公开链接（3 天），可能另计费。') : localInfo?.error || draft.target.costNote;
        const baseWarning = modelNote + (edit && job.refs.length && !job.appendLocal ? tr('本次所选图片替代原图，不会提交旧底图。') : '');
        studio.busy(busy);
        fixed?.busy(busy);
        for (const control of [cover, source, mix, el('gallery'), el('pick'), el('clear'), el('face'), el('outfit'), el('forget')]) control.disabled = busy;
        el('pin').disabled = busy || waiting;
        if (imageAction) {
            updateImage?.({ reviewing, busy, armed, ready:payReady, usesImage, baseWarning, localNotice: localInfo?.notice || '',
                waiting:waiting || referenceError || (edit && !(job.refs.length || job.reference?.kind === 'image')),
                summary:job.appendLocal ? tr('图{0} 为修改底图，前 {1} 张为参考图', job.appendLocal, job.refs.length) : tr('{0} · {1} 张', refName(lastMode), job.refs.length || 1) });
            return;
        }
        if (autoBody !== undefined) syncFigure();
        wardrobe.update(busy, waiting);
        el('config').hidden=reviewing;
        el('preview').hidden=!reviewing;
        el('audit').hidden=!reviewing;
        pay.hidden=!reviewing;
        el('heading').textContent=reviewing ? tr('画面预览') : edit ? tr('修改画面') : repeat ? tr('重新生成') : tr('智能绘图');
        el('kind').textContent=draft.target.label + (repeat && keep() && !reviewing ? '' : ' · '+kindTitle());
        el('style-note').hidden = !direction.matchesReference || hasImage();
        const size = field.value.length;
        el('count').textContent = size > 32000 ? tr('超出 {0} 字符', size - 32000) : tr('{0} 字符', size);
        intent.busy(busy);
        direction.setBusy(busy);
        picker?.busy(busy);
        const currentPlan = plan();
        el('plan-text').textContent = describePlan(currentPlan);
        const stale = accepted !== null && accepted !== signature();
        const linked = fixed.linked().length > 0;
        const changedLink = linkChanged();
        el('stale').querySelector('small').textContent = changedLink ? tr('联动预设已变更。请重新构思，避免沿用旧预设。') : tr('设置已改变，建议重新构思。也可保留原文，核对新设置后再生成。');
        el('keep').hidden = changedLink && linked;
        el('keep').textContent = changedLink ? tr('使用原始草稿') : tr('保留现有提示词');
        el('start').hidden = reviewing || stale;
        el('summary').textContent = previewSummary(currentPlan, !stale && resultInfo);
        el('hint').textContent = reviewing ? reviewHint(currentPlan, resultInfo, picker?.otherPerson(stripBrief(prose(),studio.notes))) : '';
        el('back').disabled=busy;
        el('stale').hidden = !stale;
        el('keep').disabled = busy;
        field.readOnly = busy;
        figureInput.readOnly = busy;
        figureLock.disabled = busy;
        const aiInput = draftInput();
        ai.disabled = !armed || busy || !picker || aiInput.length > 4800;
        ai.title = aiInput.length > 4800 ? tr('请先直接编辑提示词，缩短到 4800 字符以内') : tr('使用当前聊天模型构思一次');
        undo.disabled = !!editing || prior === null;
        const hasText = !!withoutHint(field.value).trim();
        pay.disabled = !reviewing || !payReady || !armed || busy || waiting || referenceError || !hasText || size > 32000 || !direction.valid() || !studio.valid;
        if (picker && !picker.valid) pay.disabled = ai.disabled = true;
        if (stale) pay.disabled = true;
        const conflict = !people() && Boolean(intent.kind === 'advance' || action());
        pay.disabled ||= !intent.valid || conflict;
        const blocked = busy || !armed || !picker?.valid || !direction.valid() || !studio.valid || !intent.valid || conflict || !fixed.valid;
        ai.disabled ||= blocked || waiting || referenceError || !(withoutHint(aiInput).trim() || studio.notes || action() || linked);
        el('direct').disabled=blocked || missingOutfit || (linked && !accepted);
        el('keep').disabled=blocked || missingOutfit || (changedLink && linked);
        if (!fixed.valid || (linked && !accepted)) pay.disabled = true;
        if (conflict) el('status').textContent = tr('推进动作需要人物，请在出场人物中取消纯环境。');
        else if (el('status').textContent.startsWith(tr('推进动作需要'))) el('status').textContent = '';
        el('rethink').disabled = el('redo').disabled = ai.disabled;
        undo.disabled ||= busy;
        const reason = aiInput.length>4800 ? ai.title : !intent.valid ? tr('请先选择或填写一条行动。') : '';
        const charge = draft.target.local ? localInfo?.notice || '' : reviewing ? tr('框内全文将原样发给所选服务商，生成 1 张{0}。重新构思按文字计费。', usesImage ? tr('，参考图另计费') : '') : tr('先预览，确认后才付费生图。仅 AI 构思或优化另收文字费用。');
        el('notice').textContent = modelNote + reason + charge + (linked ? tr('联动预设将发给文字 AI，可能计费。请核对成稿。') : '');
    };
    let lastMultiple = false, resetSource = false;
    function refreshFocus(changed) {
        if (changed) el('status').textContent = '';
        const countChanged = lastMultiple !== many();
        lastMultiple = many();
        if (resetSource || omitted !== omitDefault() || countChanged) {
            resetSource = false;
            omitted = omitDefault();
            return syncRefs();
        }
        syncText();
        update();
    }
    function momentText(value) {
        return named() ? picker.directScene(value) : value;
    }
    function aiContext() {
        if (free() || !people() || !picker || (keep() && !follow())) return '';
        const data = activeLore();
        if (['ref','custom'].includes(picker.basis)) return [picker.custom, data?.environment, data?.location].filter(Boolean).join(tr('。'));
        if (named()) return [picker.names.join(tr('、')),data?.features,data?.dynamic,data?.location].filter(Boolean).join('\n');
        if (picker.unnamedPortrait) return '';
        if (picker.basis === 'card') return [data?.features,draft.portraitInfo,lore?.environment].filter(Boolean).join(tr('。'));
        if (follow()) return [draft.context,data?.features,data?.dynamic,data?.location].filter(Boolean).join('\n');
        if (portraitMode()) return [data?.features,data?.dynamic].filter(Boolean).join(tr('。'));
        return draft.context;
    }
    // Isolate custom instructions and reference choices without duplicating uploaded files.
    const panels = new Map();
    const note = el('notes'), noteLabel = el('supplement').querySelector('label');
    const defaultLabel = noteLabel.textContent, defaultPlaceholder = note.placeholder;
    function switchCustom(wasFree) {
        panels.set(wasFree, { notes:note.value, fixed:fixed.snapshot(), choice, mix:mix.checked, face:el('face').checked,
            outfit:el('outfit').checked, figure:figureLock.checked, revision:refRevision });
        const saved = panels.get(free());
        note.value = saved?.notes ?? '';
        fixed.load(saved?.fixed,false);
        noteLabel.textContent = free() ? tr('想画什么？') : defaultLabel;
        note.placeholder = free() ? tr('自由描述画面，不带入剧情。例如：一座浮在云海上的玻璃花房。') : defaultPlaceholder;
        choice = saved?.choice ?? (explicit ? 'image' : draft.cover ? 'cover' : 'none');
        if (choice === 'portrait' && !profile) choice = draft.cover ? 'cover' : 'none';
        mix.checked = saved?.revision === refRevision && saved.mix;
        figureLock.checked = saved?.figure ?? false;
        el('restore-note').hidden = true;
        resetSource = true;
        return saved;
    }
    function switchScene(changed) {
        if (changed) {
            const previousAI = accepted !== null;
            sessions.set(session, { text:field.value === autoBody ? null : field.value, prior, refined, accepted, priorSignature, resultInfo, priorInfo, manualFinal, priorFinal });
            const wasFree = session === 'custom';
            session = intent.key;
            const panel = wasFree !== free() ? switchCustom(wasFree) : null;
            direction.setIntent(intent.kind);
            focusAction();
            const saved = sessions.get(session);
            prior = null;
            refined = saved?.refined ?? false;
            accepted = saved?.accepted ?? null;
            priorSignature = saved?.priorSignature ?? null;
            resultInfo = saved?.resultInfo ?? null;
            priorInfo = saved?.priorInfo ?? null;
            manualFinal = saved?.manualFinal ?? null;
            priorFinal = saved?.priorFinal ?? null;
            autoBody = undefined;
            el('kind').textContent = kindTitle();
            el('status').textContent = '';
            picker.refresh(false);
            if (wasFree !== free() && (!panel || panel.revision === refRevision)) {
                el('face').checked = panel?.face ?? false;
                el('outfit').checked = panel?.outfit ?? false;
            }
            if (previousAI && !saved) el('status').textContent = tr('已切换用途或分支。旧提示词保留在原选项，本页使用新草稿。');
            if (saved?.text != null) field.value = saved.text;
            if (saved?.prior != null) prior = saved.prior;
        } else if (prior !== null) {
            el('status').textContent = tr('行动已修改，请核对画面。');
        }
        update();
    }
    // Rebuild only untouched, locally constructed text. An edited scene or an AI
    // rewrite is never replaced when switching camera options or references.
    function syncText() {
        if (free()) {
            const next = note.value.trim();
            if (autoBody === undefined || field.value === autoBody) field.value = next;
            if (prior !== null && prior === autoBody) prior = next;
            autoBody = next;
            el('lore').hidden = true;
            el('lore').textContent = '';
            return;
        }
        const manual = job.refs.length > 0 || local;
        const data = activeLore();
        const appearance = data?.features && people() ? tr('人物参考：{0}。\n', data.features) : '';
        const portrait = intent.kind === 'portrait';
        let sceneText = draft.mode === 'REPEAT' ? stripBrief(withoutHint(draft.prompt),draft.previousRecipe?.notes) : draft.prompt;
        let includeState = true;
        const raw = draft.mode==='FREE' || keep() || draft.mode==='RAW_LAST';
        const sourceOnly = ['ref','custom'].includes(picker?.basis);
        if (named() && draft.original === draft.prompt && !raw) {
            const moment = !portrait ? momentText(intent.kind === 'current' && draft.mode === 'SCENARIO' ? draft.recent || draft.pose : draft.pose) : '';
            const who = picker.names.join(tr('、'));
            const shot = direction.shotLabel !== tr('自动景别') ? direction.shotLabel : many() ? tr('人物像') : draft.portraitTitle;
            sceneText = portrait ? tr('人物设定图，{0}，{1}，简洁背景。', who, shot) : (moment.includes(who) ? moment : [who, moment].filter(Boolean).join(tr('。')));
            includeState = !portrait || picker.basis==='story';
        } else if (!raw && sourceOnly && people()) {
            sceneText = [draft.name, picker.custom || tr('按参考图表现人物'), portrait ? tr('自然姿态，简洁背景') : momentText(draft.moment)].filter(Boolean).join(tr('。'));
        } else if (draft.original === draft.prompt && !raw) {
            if (!people() && intent.kind) {
                sceneText = tr('环境空镜，不画人物。{0}', lore?.environment || lore?.location ? '' : draft.scenery || '');
            } else if (portrait) {
                const user = direction.subject === 'user' || (draft.mode === 'USER' && direction.subject !== 'character');
                const subject = user ? [draft.userName,visualText(ctx.powerUserSettings?.persona_description).slice(0,650)].filter(Boolean).join(tr('。'))
                    : draft.mode === 'USER' ? draft.name : [data?.name && data.name !== draft.name && data.name, draft.portraitInfo].filter(Boolean).join(tr('。'));
                const shot = direction.shotLabel !== tr('自动景别') ? direction.shotLabel : ['pair','group'].includes(direction.subject) ? tr('人物像') : draft.portraitTitle;
                sceneText = picker?.unnamedPortrait ? tr('单人设定图，{0}，简洁背景，按参考图或画面要求设计一位主要角色。', shot) : tr('人物设定图，{0}，自然姿态，简洁背景，突出外貌与标志服饰。{1}', shot, subject || '');
                includeState = picker.basis === 'story';
            } else if (intent.kind === 'advance' || intent.kind === 'current') {
                sceneText = intent.kind==='current' && draft.mode==='SCENARIO' ? tr('近期剧情选景，挑选一个最有代表性的瞬间。\n{0}', draft.recent || draft.moment) : momentText(draft.moment);
                if (intent.kind === 'advance') sceneText = tr('前情（仅作起点）：{0}', sceneText || tr('从当前场景开始'));
            } else if (draft.mode === 'BACKGROUND') sceneText = draft.scenery || tr('场景插画');
        }
        if (!people() && draft.mode === 'BACKGROUND' && !lore?.environment && !lore?.location) {
            sceneText = tr('环境空镜，不画人物。{0}', draft.moment || draft.scenery || tr('以环境为主体'));
        }
        const retained = keep() && picker?.snapshot().basis === 'auto' && !follow();
        const nextBody = retained ? sceneText : [(!manual || named() || picker?.basis==='card') && (!omitted || named()) && appearance.trimEnd(),
            includeState && (people() ? data?.dynamic : data?.environment) && tr('当前状态：{0}。', people() ? data.dynamic : data.environment),
            data?.location && tr('场景参考：{0}。', data.location), sceneText].filter(Boolean).join('\n');
        const render = text => autoBody === undefined || text === autoBody ? nextBody : text;
        const nextText = render(field.value);
        if (nextText !== field.value) field.value = nextText;
        if (prior !== null) prior = render(prior);
        autoBody = nextBody;
        const sources = [includeState && data?.label, data?.location && tr('世界书'), appearance && field.value.includes(appearance) && data.featureLabel].filter(Boolean);
        el('lore').hidden = !sources.length && ![modes.NOW,modes.MESSAGE,modes.SCENARIO].includes(draft.title);
        el('lore').textContent = tr('草稿来源：') + (sources.length ? [...new Set(sources.join(' · ').split(' · '))].join(' · ') : tr('消息正文或角色资料'));
    }
    function syncRefs() {
        previewRequest?.abort();
        previewRequest = null;
        releasePreviews();
        thumb.hidden = true;
        thumb.removeAttribute('src');
        const refs = imageAction && !pickedHere ? [] : manualRefs();
        if (refs.length !== job.refs.length || refs.some((f,i)=>f!==job.refs[i])) refRevision++;
        job.refs = refs;
        const manual = refs.length > 0;
        const available = omitted && !draft.editImage && choice !== 'image' ? 'none' : choice;
        const allowMix = manual && refs.length < draft.target.maxRefs && available!=='none' &&
            (many() || draft.editImage || (draft.target.local && (!imageAction || available === 'image')));
        el('mix-label').hidden = !allowMix;
        if (!allowMix) mix.checked = false;
        el('mix-text').textContent = draft.target.local ? tr('同时提交{0}为图{1}', refName(available), refs.length+1) : tr('同时提交{0}为图{1}（另计费）', refName(available), refs.length+1);
        job.appendLocal = mix.checked ? refs.length+1 : undefined;
        const mode = manual && !mix.checked ? 'manual' : available;
        picker?.setRefs(manual?'manual':mode,refs,mix.checked ? mode : '');
        local = mode === 'image' || mode === 'portrait';
        cover.checked = !manual && mode === 'cover';
        job.reference = undefined;
        source.replaceChildren();
        if (!draft.editImage) source.add(new Option(tr('不使用参考图'), 'none'));
        if (last || imageAction) source.add(new Option(imageAction ? tr('当前这张图') : explicit ? tr('指定参考图') : tr('沿用上一张'), 'image'));
        if (!draft.editImage && profile && !omitted) source.add(new Option(tr('角色专属图'), 'portrait'));
        if (!draft.editImage && draft.cover && !omitted) source.add(new Option(tr('角色卡封面'), 'cover'));
        source.value = mode;
        source.hidden = manual || (!imageAction && !last && !profile) || source.length < 2;
        el('cover-label').hidden = !source.hidden || manual || !draft.cover || omitted || !!draft.editImage;
        if ((manual ? 'manual' : mode) !== lastMode) {
            const previous = !lastMode && draft.recipe?.source === mode ? draft.recipe : null;
            el('face').checked = previous ? previous.face === true : !free() && mode !== 'none';
            el('outfit').checked = previous?.outfit === true;
            lastMode = manual ? 'manual' : mode;
        }
        el('pin').hidden = !profileAvatar || profileError || many() || !!job.appendLocal || !(refs.length === 1 || mode === 'image');
        el('forget').hidden = !profile || manual || mode !== 'portrait';
        el('manage').hidden = el('pin').hidden && el('forget').hidden;
        el('pick').textContent = tr('上传');
        el('clear').hidden = !manual;
        job.cover = null;
        const label = el('refs');
        if (!imageAction) syncText();
        const mixText = tr('{0} {1} 张 + 图{2} {3}', refName('manual'), refs.length, job.appendLocal, refName(mode));
        const strip = el('ref-strip');
        strip.replaceChildren();
        strip.hidden = !manual || (refs.length === 1 && !mix.checked);
        if (!strip.hidden) refs.forEach((file,i)=>{
            const box = document.createElement('span');
            const img = document.createElement('img');
            img.src = thumbnailFor(file);
            img.alt = tr('图{0} · {1}', i+1, file.name);
            box.append(img,String(i+1));
            strip.append(box);
        });
        if (manual && !mix.checked) {
            label.textContent = tr('{0} {1} 张', refName('manual'), refs.length) + (refs.length === 1 ? ` · ${refs[0].reference ? refs[0].name.replace(/^图库 · /,'') : refs[0].name}` : '');
            if (strip.hidden) { thumb.src = thumbnailFor(refs[0]); thumb.hidden = false; }
        } else if (local) {
            const ready = result => {
                if (mode === 'image') lastPreview = result;
                job.reference = mode === 'image' ? { ...last, digest: result.digest } : { kind: 'portrait', avatar: profileAvatar, digest: result.digest };
                thumb.src = result.thumbnail;
                thumb.hidden = false;
                label.textContent = mix.checked ? mixText : mode === 'portrait' ? tr('仅使用专属图') : imageAction ? (edit ? tr('图生图 · 当前图片为修改底图') : tr('图生图 · 使用当前图片')) : tr('仅使用所选插画');
                update();
            };
            if (mode === 'portrait') ready(profile);
            else if (!last) label.textContent = tr('原图不可用，请重新选图');
            else if (lastPreview) ready(lastPreview);
            else {
                label.textContent = tr('正在读取参考图…');
                const request = previewRequest = new AbortController();
                referenceRequest({ action: 'preview', reference: last }, request.signal).then(result => {
                    if (last.digest && result.digest !== last.digest) throw Error();
                    if (previewRequest === request && dialog.open && draft.valid()) ready(result);
                }).catch(() => {
                    if (previewRequest === request) label.textContent = tr('原图不可用，请重新选图');
                });
            }
        } else if (mode==='cover') {
            const ready = result => {
                preview = result;
                job.cover = { avatar: draft.cover, digest: result.digest };
                thumb.src = result.thumbnail;
                thumb.hidden = false;
                label.textContent = mix.checked ? mixText : tr('图生图 · 仅封面画面');
                update();
            };
            if (preview) ready(preview);
            else {
                label.textContent = tr('正在读取角色封面…');
                const request = previewRequest = new AbortController();
                const limit = setTimeout(() => request.abort(), 12000);
                coverPreview({kind:'cover', avatar:draft.cover},request.signal)
                    .then(result => {
                        if (!/^data:image\/jpeg;base64,/.test(result.thumbnail) || !/^[a-f0-9]{64}$/.test(result.digest)) throw Error();
                        if (previewRequest === request && dialog.open && draft.valid()) ready(result);
                    }).catch(() => {
                        if (previewRequest !== request || !dialog.open) return;
                        if (mix.checked || draft.target.local) {
                            label.textContent=tr('封面不可用，请取消附加封面或重新选图');
                            return;
                        }
                        choice = imageAction ? 'image' : 'none';
                        syncRefs();
                        el('status').textContent = imageAction ? tr('封面不可用，已切回当前图片，请核对。') : tr('封面不可用，本次改用文字构思。也可以手动选图。');
                    }).finally(() => clearTimeout(limit));
            }
        } else label.textContent = referenceError ? tr('未能使用手动图，请重新选择') : omitted && draft.cover ? tr('按主体选择，不使用角色封面') : tr('文生图 · 不上传图片');
        update();
    }
    async function manage(event, remove) {
        if (!event.isTrusted || saving || editing || !draft.valid() || !profileAvatar) return;
        const name = profileAvatar.slice(0,-4);
        if (!window.confirm(remove ? tr('删除「{0}」的专属图？不会影响原图。', name) : tr('将当前参考图保存到酒馆，作为「{0}」的专属图？{1}', name, profile ? tr('将覆盖旧专属图。') : ''))) return;
        saving = true;
        update();
        el('status').textContent = tr('正在更新专属图…');
        try {
            const picked = job.refs.length === 1 ? job.refs[0] : null;
            const upload = !remove && picked && !picked.reference ? await portraitUpload(picked) : undefined;
            if (!dialog.open || !draft.valid()) return;
            profile = await referenceRequest({ action: remove ? 'remove' : 'save', avatar: profileAvatar,
                expected: profile?.digest ?? null, upload, reference: remove ? undefined : picked?.reference || job.reference }, signal);
            if (!dialog.open || !draft.valid()) return;
            if (remove) choice = draft.autoCover ? 'cover' : 'none';
            else if (!draft.editImage && !explicit && draft.cover) choice = 'portrait';
            syncRefs();
            el('status').textContent = remove ? tr('专属图已移除。') : tr('专属图已保存。手动选图仍优先。');
        } catch { el('status').textContent = tr('专属图更新未确认，请重新打开检查。'); }
        finally { saving = false; update(); }
    }
    function selected() {
        // Never substitute a card if a manual selection failed validation.
        mix.checked = false;
        pickedHere = true;
        referenceError = !manualRefs().length;
        syncRefs();
    }
    const timer = setTimeout(() => { armed = true; update(); }, 480);
    try {
        if (!imageAction) el('kind').textContent = kindTitle();
        const check = new AbortController();
        const limit = profileAvatar ? setTimeout(() => check.abort(), 3500) : null;
        const profileTask = profileAvatar ? referenceRequest({ action: 'profile', avatar: profileAvatar }, check.signal)
            .catch(() => { profileError = true; return null; }).finally(() => clearTimeout(limit)) : null;
        // A missing or slow linked book must not block an editable preview.
        let deadline;
        if (!imageAction) {
            try {
                lore = await Promise.race([draft.lore(), new Promise(resolve => { deadline = setTimeout(() => resolve(null), 2400); })]);
            } catch { lore = null; } finally { clearTimeout(deadline); }
            if (signal.aborted || !draft.valid()) return null;
            picker = personPicker(el, draft, lore, ctx, direction, intent, refreshFocus, selected);
            omitted = omitDefault();
            lastMultiple = many();
        }
        profile = await profileTask;
        if (signal.aborted || !draft.valid()) return null;
        if (profileError) el('status').textContent = tr('未能检查专属图，请核对本次参考来源。');
        choice = explicit ? 'image' : draft.autoCover ? (profile ? 'portrait' : 'cover') : 'none';
        if (!explicit && draft.recipe?.source) {
            const original = draft.recipe.source;
            choice = original === 'portrait' && profile ? 'portrait' : original === 'cover' && draft.cover ? 'cover' : 'none';
            if (choice !== original && !manualRefs().length) el('status').textContent = tr('已恢复画面参数，未恢复原参考图。请重新选图或确认文生图。');
        }
        mix.onchange = syncRefs;
        source.onchange = () => { choice = source.value; referenceError = false; syncRefs(); };
        cover.onchange = () => { choice = cover.checked ? 'cover' : 'none'; referenceError = false; syncRefs(); };
        el('face').onchange = update;
        figureLock.onchange = update;
        el('outfit').onchange = () => { syncText(); update(); };
        figureInput.oninput = () => {
            edits.set(figureScope, figureInput.value);
            el('figure-source').textContent = tr('· 手动');
            update();
        };
        el('pin').onclick = event => manage(event, false);
        el('forget').onclick = event => manage(event, true);
        // Reuse the settings picker so cancelling preserves the pending files on iOS.
        if (input) {
            input.before(anchor);
            dialog.append(input);
            input.addEventListener('change', selected);
        } else el('pick').hidden = true;
        el('pick').onclick = () => input?.click();
        el('gallery').onclick = async event => {
            if (!event.isTrusted || editing || saving || !draft.valid()) return;
            const items = await chooseGallery({ draft, replace:job.refs.length > 0 });
            if (items && dialog.open && draft.valid() && setManualRefs(items)) selected();
        };
        el('clear').onclick = () => {
            document.getElementById('ais-clear-refs')?.click();
            pickedHere = false;
            if (imageAction) choice = 'image';
            referenceError = false;
            syncRefs();
        };
        if (!imageAction) el('action-text').onchange = () => { focusAction(); syncText(); update(); };
        field.oninput = () => {
            tail = editedTail(initialFinal, field.value, tail);
            initialFinal = field.value;
            manualFinal = { key:signature(), main:mainText(), body:prose(), suffix, tail, literal:fixed.value() };
            refined = false;
            if (resultInfo) { resultInfo.shot=''; resultInfo.pinned = resultInfo.covered = false; }
            if (prose().length > 4800) el('status').textContent = tr('草稿超过 4800 字符，缩短后可用 AI 提炼。');
            else if (el('status').textContent.startsWith(tr('草稿超过'))) el('status').textContent = '';
            update();
        };
        undo.onclick = () => {
            if (prior === null) return;
            field.value = prior;
            prior = null;
            accepted = priorSignature;
            resultInfo = priorInfo;
            priorInfo = null;
            priorSignature = null;
            manualFinal = priorFinal;
            priorFinal = null;
            refined = Boolean(resultInfo && !manualFinal);
            if (linkChanged() || (fixed.linked().length && !accepted)) {
                suffix = tail = '';
                page(false);
                return;
            }
            showFinal();
            el('status').textContent = '';
            update();
        };
        el('keep').onclick = () => {
            if (el('keep').disabled) return;
            if (linkChanged()) {
                field.value = autoBody || studio.notes;
                accepted = resultInfo = prior = manualFinal = null;
                refined = false;
            } else {
                accepted = signature();
                resultInfo = fixed.linked().length ? { linked:JSON.stringify(fixed.linked()) } : null;
            }
            el('status').textContent = tr('已保留正文，请核对最终提示词。');
            page(true);
        };
        el('direct').onclick = () => {
            if (!field.value.trim() && studio.notes) field.value=studio.notes;
            page(true);
        };
        el('back').onclick = () => {
            // A directly edited custom prompt is the instruction itself, not an extra constraint.
            if (free() && !refined && accepted === null && prose() !== autoBody && prose().length <= note.maxLength) {
                note.value = prose();
                autoBody = prose();
                if (manualFinal) manualFinal.key = signature();
            }
            el('status').textContent='';
            page(false);
        };
        el('cancel').onclick = close;
        pay.onclick = event => {
            if (!event.isTrusted || !reviewing || !payReady || pay.disabled || approved || editing) return;
            if (!draft.valid() || signal.aborted || (intent.action && !draft.actionValid())) return close();
            if (!hasImageKey(job.target)) {
                el('status').textContent=tr('尚无可用生图密钥。请先复制提示词，再返回「模型与默认参数」保存密钥。未提交。');
                return;
            }
            if (draft.target.publicRefs && refCount()) {
                const count = refCount();
                if (count > draft.target.maxRefs || !window.confirm(tr('{0} 需要公开链接。\n将 {1} 张参考图的去元数据副本上传到 APIMart，保留 3 天，持链接者可访问。超出免费额度可能另收上传费，即使生图失败也可能保留已上传的副本。\n确认上传并付费生成 1 张？', draft.target.label, count))) return;
                job.publicUploadCount = count;
            }
            approved = true;
            pay.disabled = true;
            job.prompt = field.value;
            // No file paths, image bytes or account-wide preferences in chat metadata.
            if (imageAction) {
                job.recipe = { version:2, generator, intent:imageAction, avatar:draft.avatar, options, source:lastMode, appended:job.appendLocal ? choice : undefined };
                close();
                return;
            }
            job.recipe = { version:2, generator, intent:keep() ? draft.previousRecipe?.intent || 'keep' : intent.kind, cast:picker.snapshot(), basisLabel:picker.basisLabel,
                options, avatar: draft.avatar, direction: direction.snapshot(), notes: studio.notes, person: solo() || undefined,
                source: lastMode, appended:job.appendLocal ? choice : undefined, face: el('face').checked, outfit: el('outfit').checked, story: follow(),
                lockFigure: figureLock.checked, figure: figure() || undefined, action: action() || undefined };
            direction.save();
            close();
        };
        ai.onclick = el('rethink').onclick = el('redo').onclick = async event => {
            if (!event.isTrusted || ai.disabled || editing || imageAction === 'repeat') return;
            if (!draft.valid() || (intent.action && !draft.actionValid())) return close();
            const controller = new AbortController();
            editing = controller;
            const timeout = setTimeout(() => controller.abort(), 45000);
            el('status').textContent = edit ? tr('正在优化修改要求，尚未提交生图…') : tr('正在构思画面，尚未提交生图…');
            update();
            try {
                const linked = fixed.linked();
                if (edit) {
                    const result = await rewrite(SillyTavern.getContext(), draft, note.value.trim(), controller.signal, null, false, linked);
                    if (!dialog.open || !draft.valid()) return close();
                    if (controller.signal.aborted || !result) throw Error();
                    updateImage.setRefined(result.text);
                    el('status').textContent = '';
                    page(true);
                    return;
                }
                // A stale AI draft may contain the previous person's outfit, body or action.
                // Rebuild from selected sources on explicit retry; never discard hand edits.
                const stale = accepted !== null && accepted !== signature();
                const body = prose();
                const inputText = stripBrief(draftInput(),resultInfo?.brief);
                const requested = signature();
                const requestPlan = plan();
                // In custom mode a direct manual rewrite replaces, rather than supplements, the initial idea.
                if (free() && !refined && !stale && body !== autoBody && !resultInfo?.pinned) {
                    requestPlan.补充要求 = inputText.length <= 1000 ? cleanBrief(inputText) : undefined;
                }
                // The auto draft is a projection for direct drawing, not a second,
                // potentially masked account of the scene for the text model.
                const plot = follow() ? draft.plot : undefined;
                const omitAuto = plot && !keep() && inputText === autoBody && (plot.本层 || plot.本层画面);
                const result = await rewrite(SillyTavern.getContext(), draft, omitAuto ? '' : inputText.trim(), controller.signal, {
                    kind: !people() ? 'empty' : intent.kind, context: aiContext(), plot, plan:requestPlan, figure:figure(),
                }, event.currentTarget === el('rethink'), linked);
                if (!dialog.open || !draft.valid()) return close();
                if (controller.signal.aborted || !result) throw Error();
                prior = body;
                priorFinal = manualFinal;
                manualFinal = null;
                priorSignature = accepted;
                priorInfo = resultInfo;
                const brief = requestPlan.补充要求;
                const reviewed = keepBrief(withoutHint(result.text), brief, edit);
                resultInfo = { shot:result.shot, imagined:result.imagined, brief, pinned:!!reviewed.pinned, covered:reviewed.covered, linked:JSON.stringify(linked) };
                refined = true;
                accepted = requested;
                field.value = reviewed.text;
                el('status').textContent = '';
                page(true);
            } catch (err) {
                el('status').textContent = controller.signal.aborted ? tr('构思超时，原文已保留。') : (/^(请先连接|请等角色|没有得到)/.test(err?.message) ? err.message : tr('构思请求失败，原文已保留。可以直接编辑提示词。'));
            } finally {
                clearTimeout(timeout); editing = null; update();
            }
        };
        dialog.addEventListener('keydown', event => event.stopPropagation());
        signal.addEventListener('abort', close, { once: true });
        ctx.eventSource.on(ctx.eventTypes.CHAT_CHANGED, changed);
        document.body.append(dialog);
        if (imageAction) updateImage = imagePanel(el, draft, studio, page, update, fixed);
        syncRefs();
        if (imageAction === 'repeat') page(true);
        if (!imageAction && !withoutHint(field.value).trim()) el('status').textContent = tr('本层没有可提取的画面，请直接填写想画的内容。');
        const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
        dialog.showModal();
        await closed;
        if (approved && !signal.aborted && draft.valid()) return job;
        approved = false;
        return null;
    } finally {
        clearTimeout(timer);
        clearTimeout(reviewTimer);
        previewRequest?.abort();
        releasePreviews();
        if (input) {
            input.removeEventListener('change', selected);
            anchor.replaceWith(input);
        }
        editing?.abort();
        ctx.eventSource.removeListener(ctx.eventTypes.CHAT_CHANGED, changed);
        signal.removeEventListener('abort', close);
        dialog.remove();
        if (!approved) job.release();
    }
}

// Gate the final fetch as well: changing source or /imagine edit=false cannot bypass approval.
export async function submitImage(job, signal, clearRefs, progress) {
    if (!job || job !== active || !job.prompt || job.sent || !job.draft.valid()) throw Error(tr('请重新确认绘图提示词。'));
    job.sent = true;
    const { prompt, options, refs } = job;
    if (refs.length) progress?.(tr('处理参考图'));
    const images = await Promise.all(refs.map(file => file.reference || getBase64Async(file)));
    if (!job.draft.valid() || signal.aborted) throw Error(tr('聊天已切换或操作已取消。'));
    const appendLocal = job.appendLocal;
    const reference = refs.length && !appendLocal ? undefined : job.reference;
    const cover = (refs.length && !appendLocal) || reference ? undefined : job.cover;
    if (job.draft.imageAction) {
        const useCurrent = job.recipe.source === 'image' || job.recipe.appended === 'image';
        if (useCurrent && (reference?.kind !== 'image' || !reference.digest || reference.path !== job.draft.sourceImage?.path)) {
            throw Error(tr('当前图片未能确认，未提交生图，请重新打开。'));
        }
        if (!images.length && !reference && !cover && (job.draft.editImage || job.recipe.source !== 'none')) {
            throw Error(tr('参考图不可用，未提交生图，请重新选图。'));
        }
    }
    const publicUploadCount = job.publicUploadCount;
    if (job.draft.target.publicRefs && (publicUploadCount || 0) !== images.length + Number(Boolean(cover || reference))) {
        throw Error(tr('参考图数量已变化，请重新确认上传。'));
    }
    const requireBase = Boolean(job.draft.imageAction);
    const primary = requireBase && appendLocal ? appendLocal - 1 : undefined;
    const result = await generate({ ...job.target, prompt, options, images, cover, reference, appendLocal, publicUploadCount, requireBase, primary }, () => job.draft.valid(), signal, progress);
    if (job.draft.valid()) {
        if (refs.length) clearRefs();
        clearPending();
    }
    return result;
}
