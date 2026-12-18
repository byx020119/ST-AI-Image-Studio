import { tr } from './i18n.js';
export const context = () => SillyTavern.getContext();
export const config = () => context().extensionSettings.aiImageStudio;
export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('');
export const warn = (e) => toastr.warning(e?.message || tr('操作未完成，请刷新后重试。'), tr('AI增强生图'), { escapeHtml: true });
export function currentChat() {
    const c = context(),
        id = c.getCurrentChatId(),
        group = c.groupId,
        avatar = c.characters[c.characterId]?.avatar;
    return () => {
        const now = context();
        return now.groupId === group && now.getCurrentChatId() === id && now.characters[now.characterId]?.avatar === avatar;
    };
}
export function modal(title, html) {
    const d = document.createElement('dialog');
    d.className = 'ais-dialog';
    d.setAttribute('aria-label', title);
    d.innerHTML = `<header><strong></strong><button type="button" data-do="close" aria-label="${tr('关闭')}" autofocus>×</button></header>${html}`;
    d.querySelector('strong').textContent = title;
    d.querySelector('[data-do=close]').onclick = () => d.close();
    d.onkeydown = (e) => e.stopPropagation();
    document.body.append(d);
    return d;
}
export function imageUrl(raw) {
    if (typeof raw !== 'string' || !/^\/?user\/images\/(?:[^/\\]+\/)?[^/\\]+\.(?:png|jpe?g|webp)$/i.test(raw))
        throw Error(tr('仅支持酒馆本地图片。'));
    const parts = raw.replace(/^\//, '').split('/');
    if (parts.some((x) => x.startsWith('.'))) throw Error(tr('图片路径无效'));
    return '/' + parts.map(encodeURIComponent).join('/');
}
