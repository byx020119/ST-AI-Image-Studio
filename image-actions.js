import { recipeOf } from './messages.js';
import { tr } from './i18n.js';
import { referenceAction } from './browser-media.js';

let pending;
export function clearPending() { pending = null; }
const local = item => item?.source === 'generated' && (!item.type || item.type === 'image') && /^\/?user\/images\/(?:[^/\\]+\/)?[^/\\]+\.(?:jpe?g|png|webp)$/i.test(item.url);
export const asImage = item => local(item) ? { kind: 'image', path: item.url } : null;

export function previousImage(ctx, draft) {
    if (draft.editImage) return draft.editImage;
    if (pending && pending.chat === ctx.getCurrentChatId() && pending.group === ctx.groupId && pending.avatar === draft.avatar && pending.valid()) return pending.image;
    for (let i = draft.end ? draft.end - 1 : ctx.chat.length - 1; i >= 0; i--) {
        const message = ctx.chat[i];
        if (!message || (ctx.groupId && (!draft.avatar || message.original_avatar !== draft.avatar))) continue;
        const items = message.extra?.media;
        if (!Array.isArray(items)) continue;
        const image = asImage(items[message.extra.media_index]) || asImage(items.findLast(local));
        if (image) return image;
    }
    return null;
}
export function isPending(image) { return Boolean(pending && pending.image === image); }

export async function referenceRequest(body, signal) {
    const controller = new AbortController();
    const stop = () => controller.abort();
    if (signal?.aborted) stop();
    signal?.addEventListener('abort', stop, { once: true });
    const timeout = setTimeout(stop, 18000);
    try {
        const data = await referenceAction(body, controller.signal);
        if (data === null && ['profile', 'remove'].includes(body.action)) return null;
        if (!/^[a-f0-9]{64}$/.test(data?.digest) || !/^data:image\/jpeg;base64,/.test(data?.thumbnail)) throw Error(tr('请刷新页面后重试。'));
        return data;
    } finally {
        clearTimeout(timeout);
        signal?.removeEventListener('abort', stop);
    }
}

function showInfo(item, ref, avatar, chat, group, valid) {
    if (document.querySelector('#sr-info')) return;
    const dialog = document.createElement('dialog');
    dialog.id = 'sr-info';
    dialog.innerHTML = `<strong></strong><textarea readonly aria-label="${tr('图片提示词')}"></textarea><img hidden alt="${tr('所选插画')}"><small role="status"></small><div><button type="button" data-act="copy">${tr('复制')}</button><button type="button" data-act="next" hidden>${tr('下次使用')}</button><button type="button" data-act="pin" hidden>${tr('保存为专属')}</button><button type="button" data-act="close" autofocus>${tr('关闭')}</button></div>`;
    const btn = key => dialog.querySelector(`[data-act="${key}"]`);
    const status = dialog.querySelector('small'), area = dialog.querySelector('textarea'), img = dialog.querySelector('img');
    const controller = new AbortController();
    dialog.querySelector('strong').textContent = ref ? tr('设为参考') : tr('图片提示词');
    area.hidden = btn('copy').hidden = Boolean(ref);
    area.value = item.title || '';
    if (!ref && !area.value) status.textContent = tr('这张图没有保存提示词。');
    else if (!ref) {
        const recipe = recipeOf(item);
        const members = Array.isArray(recipe?.cast?.members) ? recipe.cast.members : [];
        const names = members.map(p => `${p.user ? tr('用户') : p.name}${p.observer ? tr('（视点）') : ''}${p.ref ? tr(' · 图')+p.ref : ''}`);
        status.textContent = recipe?.version === 2 ? [recipe.basisLabel, ...names].filter(Boolean).join(' / ') : tr('旧图 · 保留原提示词。可通过重新生成或修改画面核对人物与镜头。');
    }
    btn('copy').onclick = async () => {
        try { await navigator.clipboard.writeText(area.value); status.textContent = tr('已复制'); }
        catch { area.select(); status.textContent = tr('请长按复制。'); }
    };
    btn('close').onclick = () => dialog.close();
    dialog.onkeydown = event => event.stopPropagation();
    dialog.onclose = () => { controller.abort(); dialog.remove(); };
    document.body.append(dialog);
    dialog.showModal();
    if (!ref) return;
    status.textContent = tr('正在读取本地图片…');
    referenceRequest({ action: 'preview', reference: ref }, controller.signal).then(preview => {
        if (!dialog.open || !valid()) return dialog.close();
        img.src = preview.thumbnail;
        img.hidden = false;
        status.textContent = tr('下次使用仅限当前聊天。专属图跨聊天保留。手动选图始终优先。');
        btn('next').hidden = false;
        btn('pin').hidden = !avatar;
        const image = { ...ref, digest: preview.digest };
        btn('next').onclick = event => {
            if (!event.isTrusted || !valid()) return dialog.close();
            pending = { image, avatar, chat, group, valid };
            dialog.close();
            toastr.info(tr('已选为下次参考图，可在预览中更改。'));
        };
        btn('pin').onclick = async event => {
            if (!event.isTrusted || !valid()) return dialog.close();
            btn('pin').disabled = true;
            try {
                const old = await referenceRequest({ action: 'profile', avatar }, controller.signal);
                if (!dialog.open || !valid()) return dialog.close();
                if (!window.confirm(tr('将这张图{0}「{1}」的专属参考图？{2}', old ? tr('替换为') : tr('保存为'), avatar.slice(0,-4), old ? tr('旧专属图将被覆盖。') : ''))) return;
                await referenceRequest({ action: 'save', avatar, reference: image, expected: old?.digest ?? null }, controller.signal);
                status.textContent = tr('已保存。下次绘制该角色时默认使用。');
            } catch { status.textContent = tr('未能确认保存结果，请重新打开预览检查。'); }
            finally { btn('pin').disabled = false; }
        };
    }).catch(() => { status.textContent = tr('本地图片不可用，请检查原图。'); });
}

// Decorate only real, generated message attachments. Repaint just the nodes added
// by the gallery, including when a swipe or list view replaces the active image.
export function installGallery(generate, describe, checkImage) {
    const chat = document.getElementById('chat');
    const selector = '.mes_media_wrapper > .mes_img_container[data-index]';
    function decorate(box) {
        if (box.querySelector(':scope > .sr-actions')) return;
        const messageEl = box.closest('.mes[mesid]');
        if (!messageEl || box.closest('.mes_text')) return;
        const ctx = SillyTavern.getContext(), mid = Number(messageEl.getAttribute('mesid')), index = Number(box.dataset.index);
        const message = ctx.chat[mid], item = message?.extra?.media?.[index];
        if (!item || item.type !== 'image' || !recipeOf(item) || item.source !== 'generated') return;
        const bar = document.createElement('div');
        bar.className = 'sr-actions';
        const image = asImage(item);
        for (const [action, title] of [['repeat',tr('重新生成')],['edit',tr('修改画面')],['ref',tr('设为参考')],['prompt',tr('提示词')],['vision',tr('识图')],['check',tr('成图核对')]]) {
            if (!image && ['edit','ref','check'].includes(action)) continue;
            const b = document.createElement('button');
            b.type = 'button';
            b.dataset.action = action;
            b.textContent = title;
            bar.append(b);
        }
        bar.onclick = async event => {
            event.stopPropagation();
            const action = event.target.closest('button')?.dataset.action;
            if (!event.isTrusted || !action) return;
            const c = SillyTavern.getContext();
            if (c.chat[Number(messageEl.getAttribute('mesid'))] !== message || message.extra?.media?.[index] !== item) return;
            const id = c.getCurrentChatId(), group = c.groupId, swipe = message.swipe_id, url = item.url;
            const owner = group ? c.characters.find(x => x?.avatar === (message.original_avatar || recipeOf(item)?.avatar)) : c.characters[c.characterId];
            const avatar = /\.png$/i.test(owner?.avatar) ? owner.avatar : null;
            const valid = () => {
                const now = SillyTavern.getContext();
                return now.getCurrentChatId() === id && now.groupId === group && now.chat.includes(message) && message.swipe_id === swipe
                    && message.extra?.media?.[index] === item && item.url === url;
            };
            if (['prompt','ref'].includes(action)) showInfo(item, action === 'ref' ? image : null, avatar, id, group, valid);
            else if (action === 'vision') describe(item, valid);
            else if (action === 'check') {
                const title = item.title, current = () => valid() && item.title === title;
                const correction = await checkImage({ url, title }, current);
                if (correction && current()) generate({ message, action: 'edit', item, valid: current, correction });
            } else if (action === 'repeat' || action === 'edit') generate({ message, action, item, valid });
        };
        box.append(bar);
    }
    const scan = node => {
        if (node.nodeType !== 1) return;
        if (node.matches(selector)) decorate(node);
        else if (!node.closest('.mes_text, .sr-actions')) node.querySelectorAll(selector).forEach(decorate);
    };
    new MutationObserver(records => {
        for (const record of records) for (const node of record.addedNodes) scan(node);
    }).observe(chat, { subtree: true, childList: true });
    scan(chat);
}
