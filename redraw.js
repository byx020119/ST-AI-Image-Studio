import { recipeOf } from './messages.js';
import { tr } from './i18n.js';
// A saved illustration is not a new story scene. Only the attachment and
// selected output/reference controls are relevant. Never load the cast or lore.
export function imageDraft(ctx, message, item, action, valid) {
    const id = ctx.getCurrentChatId(), group = ctx.groupId, index = ctx.chat.indexOf(message);
    const position = message.extra?.media?.indexOf(item) ?? -1;
    const swipe = message.swipe_id, body = message.mes, url = item.url, title = item.title;
    const owner = current => group
        ? current.characters.find(c => c?.avatar === (message.original_avatar || recipeOf(item)?.avatar))
        : current.characters[current.characterId];
    const character = owner(ctx), avatar = character?.avatar;
    const edit = action === 'edit';
    const prompt = title ?? message.extra?.title;
    return {
        imageAction: edit ? 'edit' : 'repeat', avatar, name:character?.name, end:index + 1,
        cover: !edit && /\.png$/i.test(avatar) ? avatar : null,
        prompt: !edit && typeof prompt === 'string' ? prompt : '',
        previousOptions: recipeOf(item)?.options,
        previousModel: recipeOf(item)?.generator,
        valid() {
            const now = SillyTavern.getContext();
            return (!valid || valid()) && now.getCurrentChatId() === id && now.groupId === group && owner(now)?.avatar === avatar
                && now.chat[index] === message && message.swipe_id === swipe && message.mes === body
                && position >= 0 && message.extra?.media?.[position] === item && item.url === url && item.title === title;
        },
    };
}

// Keep this request separate from directorPrompt: no image, previous prompt,
// story, actor names, locks, options or hidden recipe are passed to the writer.
export function editMessages(request) {
    return [
        { role:'system', content:tr('把用户的修改要求润色成一段可直接交给图像编辑模型的中文指令。只处理用户明确要求的改动，写清对象、动作、范围和目标效果，保留左右、数量、颜色、程度、否定和保持不变的要求。以底图为准，未提及的内容保持不变。你看不到底图，不猜测原图细节，不自创人物、场景、服饰、画风或镜头。简短要求就简短表达，不扩写成新画面。只输出编辑指令，不加标题、解释或其他内容。') },
        { role:'user', content:request },
    ];
}

export function imagePanel(el, draft, studio, page, change) {
    const edit = draft.imageAction === 'edit';
    const field = el('text'), notes = el('notes'), restore = el('undo');
    const ai = el('ai'), direct = el('direct'), rethink = el('rethink');
    el('intent').hidden = el('plan-area').hidden = el('fine').hidden = el('direction').hidden = true;
    el('audit-area').hidden = el('style-note').hidden = true;
    el('supplement').hidden = el('back').hidden = rethink.hidden = !edit;
    el('summary').hidden = !edit;
    el('more').querySelector('summary').textContent = tr('输出设置');
    el('kind').textContent = draft.target.label;
    el('history').hidden = false;
    el('history').textContent = edit ? tr('只优化你写的修改要求。原图保留，新图另存。')
        : draft.prompt.trim() ? tr('已载入原提示词，可直接编辑。原图会保留。') : tr('这张图没有保存提示词，请在下方填写。');
    if (edit) {
        el('thumb').alt = tr('本次修改底图');
        rethink.textContent = tr('再次优化');
        el('back').textContent = tr('改要求');
    } else {
        field.value = draft.prompt;
        el('preview').after(el('more'));
    }
    restore.textContent = edit ? tr('还原要求') : tr('恢复原提示词');
    const original = () => edit ? notes.value.trim() : draft.prompt;
    restore.onclick = () => { field.value = original(); change(); };
    field.oninput = change;
    el('back').onclick = () => { el('status').textContent = ''; page(false); };
    direct.onclick = () => {
        if (!edit || direct.disabled) return;
        field.value = original();
        el('status').textContent = '';
        page(true);
    };
    return function update({ reviewing, busy, ready, armed, waiting, usesImage, baseWarning, summary, localNotice }) {
        el('heading').textContent = edit ? (reviewing ? tr('确认修改') : tr('修改画面')) : tr('重新生成');
        el('config').hidden = edit && reviewing;
        el('preview').hidden = !reviewing;
        el('start').hidden = reviewing;
        el('confirm').hidden = !reviewing;
        el('summary').textContent = edit ? tr('图生图 · ') + summary : summary;
        const size = field.value.length;
        el('count').textContent = size > 32000 ? tr('超出 {0} 字符', size-32000) : tr('{0} 字符', size);
        field.readOnly = busy;
        el('back').disabled = busy;
        restore.disabled = busy || field.value === original();
        const blocked = busy || waiting || !studio.valid || (edit && !original());
        direct.disabled = ai.disabled = rethink.disabled = !edit || !armed || blocked;
        el('confirm').disabled = !reviewing || !ready || !armed || blocked || !field.value.trim() || size > 32000;
        el('notice').textContent = baseWarning + (draft.target.local ? localNotice : reviewing
            ? tr('确认后按框内全文生成 1 张{0}。', usesImage ? tr('，参考图另计费') : tr('（文生图）')) + (edit ? tr('再次优化只使用原修改要求，另收文字费用。') : tr('不调用文字 AI。'))
            : tr('AI 优化仅发送修改要求，按文字计费；直接修改不调用文字 AI。确认后才付费生图。'));
    };
}
