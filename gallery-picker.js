import { tr } from './i18n.js';
import { gallery, galleryPageSize } from './browser-media.js';

// A File or a local, digest-checked gallery selection. Never put gallery
// thumbnails into a file input or send them in place of the original image.
let selected = [];
export const manualRefs = () => [...selected];
export function setManualRefs(items, fromUpload = false) {
    if (items.length > 10 || items.some(x => !x.reference && !['image/jpeg','image/png','image/webp'].includes(x.type)) ||
        items.reduce((sum,x)=>sum + (x.size || 0),0) > 12 * 1024 * 1024) {
        toastr.warning(tr('请选择最多 10 张 JPEG、PNG 或 WebP，总大小不超过 12 MiB'));
        return false;
    }
    const input = document.getElementById('ais-refs');
    if (!fromUpload && input) input.value = '';
    selected = [...items];
    const status = document.getElementById('ais-ref-status');
    if (status) status.textContent = selected.length ? tr('下次确认生图只用这 {0} 张图：{1}', selected.length, selected.map(x=>x.name).join(tr('、'))) : tr('未选手动参考图 · 人物与剧情默认参考角色封面');
    return true;
}

// Use the same destination for new images and the initial gallery view.
export function galleryFolder(ctx, draft) {
    const card = ctx.characters[ctx.characterId];
    const avatar = draft?.avatar ?? card?.avatar;
    const mapped = avatar && ctx.extensionSettings.gallery?.folders?.[avatar];
    if (mapped) return { preferred: mapped };
    if (ctx.groupId) return { preferred: String(ctx.groupId) };
    const fallback = avatar?.replace(/\.png$/i, '');
    return { preferred: card?.name || fallback || draft?.name, fallback };
}

export function galleryLabel(item) {
    const date = new Date(item.time);
    return item.time ? `${item.folder || tr('图库')} · ${date.getMonth()+1}/${date.getDate()}` : item.folder;
}

export async function chooseGallery({ draft, single = false, replace = false, manage, removeGallery, forVision = false } = {}) {
    if (document.getElementById('sr-library')) return;
    const ctx = SillyTavern.getContext(), card = ctx.characters[ctx.characterId];
    const avatar = draft?.avatar ?? card?.avatar;
    const chat = ctx.getCurrentChatId(), group = ctx.groupId;
    const valid = () => {
        const now = SillyTavern.getContext();
        return (draft ? draft.valid() : now.getCurrentChatId() === chat && now.groupId === group && now.characters[now.characterId]?.avatar === avatar);
    };
    if (!valid()) return;
    const dialog = document.createElement('dialog');
    dialog.id = 'sr-library';
    dialog.setAttribute('aria-label',tr('从图库选择参考图'));
    dialog.innerHTML = `<header><strong>${tr('选择参考图')}</strong><button type="button" data-id="close" autofocus>${tr('取消')}</button></header>
        <select data-id="folder" aria-label="${tr('图库文件夹')}" disabled><option>${tr('正在读取图库…')}</option></select>
        <div data-id="info"><small data-id="status" role="status"></small><button type="button" data-id="remove-folder" hidden>${tr('删除图库')}</button></div><div data-id="grid"></div>
        <div data-id="pages" hidden><button type="button" data-id="prev">${tr('上一页')}</button><span></span><button type="button" data-id="next">${tr('下一页')}</button></div>
        <footer><button type="button" data-id="reset">${tr('清空选择')}</button><button type="button" data-id="use" disabled>${tr('使用所选图片')}</button></footer>`;
    const get = id => dialog.querySelector(`[data-id="${id}"]`);
    const folder = get('folder'), grid = get('grid'), status = get('status'), use = get('use');
    if (manage || forVision) {
        const title = forVision ? tr('选择识图图片') : tr('我的图库');
        dialog.setAttribute('aria-label', title);
        dialog.querySelector('strong').textContent = title;
        dialog.querySelector('footer').hidden = true;
    }
    const picks = new Map();
    const { preferred, fallback } = galleryFolder(ctx, draft);
    const scope = group ? tr('当前群聊') : tr('当前角色');
    const parent = draft && document.getElementById('ais-review');
    let page = 0, request, result;
    const close = () => { request?.abort(); if (dialog.open) dialog.close(); };
    const refresh = () => {
        const paths = [...picks.keys()];
        for (const button of grid.children) {
            const number = paths.indexOf(button.dataset.path)+1;
            button.setAttribute('aria-pressed', String(number > 0));
            button.querySelector('b').textContent = number || '';
        }
        use.disabled = !picks.size;
        get('reset').disabled = !picks.size;
        use.textContent = picks.size ? tr('使用 {0} 张', picks.size) : tr('使用所选图片');
    };
    async function show(target, index, report = '') {
        request?.abort();
        const controller = request = new AbortController();
        const timeout = setTimeout(()=>controller.abort(),35000);
        grid.replaceChildren();
        const remove = get('remove-folder');
        remove.hidden = true;
        remove.onclick = null;
        get('pages').hidden = true;
        status.textContent = tr('正在读取缩略图…');
        try {
            const cleared = ctx.extensionSettings.aiImageStudio?.clearedGalleries;
            const data = await gallery({preferred, fallback, folder:target, page:index, cleared:Array.isArray(cleared) ? cleared : []},controller.signal);
            if (!dialog.open || controller !== request) return;
            if (!valid()) return close();
            if (!Array.isArray(data.items) || !Array.isArray(data.folders)) throw Error();
            const current = data.currentFolder ?? (data.folders.includes(preferred) ? preferred : fallback);
            folder.replaceChildren();
            if (current) folder.add(new Option(`${scope} · ${current}`, current));
            folder.add(new Option(tr('全部图片'),''));
            for (const name of data.folders) if (name !== current) folder.add(new Option(name,name));
            folder.value = data.folder ?? '';
            folder.disabled = false;
            page = data.page;
            if (manage && removeGallery && !forVision && data.folder && data.folders.includes(data.folder)) {
                remove.hidden = false;
                const same = () => dialog.open && controller === request && folder.value === data.folder && valid();
                remove.onclick = async event => {
                    if (!event.isTrusted || !same() || remove.disabled) return;
                    remove.disabled = true;
                    try {
                        const result = await removeGallery(data.folder, data.rows, same);
                        if (same() && result) await show(result.empty ? undefined : data.folder, result.empty ? 0 : page, result.message);
                    } finally { remove.disabled = false; }
                };
            }
            status.textContent = data.total ? tr('共 {0} 张 · {1}{2}', data.total, single ? tr('单选') : tr('按点选顺序编号，最多 10 张'), replace ? tr(' · 将替换已选图') : '') : tr('暂无可用图片，可切换文件夹或上传。');
            if (!data.total && current && data.folder === current) status.textContent = tr('{0}暂无图片，可切换到「全部图片」查看其他图库。', scope);
            if (forVision && data.total) status.textContent = tr('共 {0} 张 · 点图预览，确认后才识图。', data.total);
            if (manage && data.total) status.textContent = tr('共 {0} 张 · 点开大图后可左右滑动切换', data.total);
            if (report) status.textContent = report + ' ' + status.textContent;
            for (const [offset, item] of data.items.entries()) {
                const button = document.createElement('button');
                button.type = 'button';
                button.dataset.path = item.path;
                button.innerHTML = '<img alt=""><b></b><span></span>';
                const label = galleryLabel(item);
                button.setAttribute('aria-label',label+' '+new Date(item.time).toLocaleTimeString());
                button.querySelector('span').textContent = label;
                if (item.unavailable || !/^data:image\/jpeg;base64,/.test(item.thumbnail) || !/^[a-f0-9]{64}$/.test(item.digest)) {
                    button.disabled = true;
                    button.querySelector('span').textContent = tr('图片不可用');
                } else {
                    button.querySelector('img').src = item.thumbnail;
                    const ref = { kind:'gallery', path:item.path, digest:item.digest };
                    if (picks.has(item.path) && picks.get(item.path).reference.digest !== item.digest) picks.delete(item.path);
                    button.onclick = async event => {
                        if (!event.isTrusted || !valid()) return close();
                        if (forVision) {
                            // A vision selection is never a pending drawing reference.
                            result = ref;
                            return close();
                        }
                        if (manage) {
                            const { action, index, correction } = await manage(data.rows, data.page * galleryPageSize + offset, () => dialog.open && valid());
                            if (action === 'close' || !dialog.open || !valid()) return close();
                            if (action === 'edit') {
                                const row = data.rows[index];
                                if (row && correction?.path === row.path && correction.digest === row.digest) result = correction;
                                return close();
                            }
                            const destination = Math.floor(index / galleryPageSize);
                            if (action === 'reload' || destination !== page) await show(data.folder, destination);
                            if (action !== 'reload' && dialog.open && valid()) grid.children[index % galleryPageSize]?.focus();
                            return;
                        }
                        if (picks.has(item.path)) picks.delete(item.path);
                        else {
                            if (single) picks.clear();
                            if (picks.size >= 10) { status.textContent = tr('已选 10 张，点选已选中的图片可取消。'); return; }
                            picks.set(item.path,{ name:tr('图库 · ')+label, thumbnail:item.thumbnail, reference:ref });
                        }
                        refresh();
                    };
                }
                grid.append(button);
            }
            get('pages').hidden = data.pages <= 1;
            get('pages').querySelector('span').textContent = `${page+1} / ${data.pages}`;
            get('prev').disabled = page === 0;
            get('next').disabled = page+1 >= data.pages;
            refresh();
            grid.scrollTop = 0;
        } catch {
            if (!dialog.open || controller !== request) return;
            status.textContent = report ? report + ' ' + tr('请重新打开图库核对。') : tr('图库读取失败，原参考图未改变。');
            const retry = document.createElement('button');
            retry.type = 'button'; retry.textContent = tr('重试');
            retry.onclick = () => show(target,index);
            status.append(retry);
        } finally { clearTimeout(timeout); }
    }
    get('close').onclick = close;
    get('reset').onclick = () => { picks.clear(); refresh(); };
    get('prev').onclick = () => show(folder.value || null,page-1);
    get('next').onclick = () => show(folder.value || null,page+1);
    folder.onchange = () => show(folder.value || null,0);
    use.onclick = event => {
        if (event.isTrusted && valid() && picks.size) result = [...picks.values()];
        close();
    };
    dialog.onkeydown = event=>event.stopPropagation();
    document.body.append(dialog);
    const closed = new Promise(resolve=>dialog.addEventListener('close',resolve,{once:true}));
    try {
        parent?.addEventListener('close',close);
        ctx.eventSource.on(ctx.eventTypes.CHAT_CHANGED,close);
        dialog.showModal();
        refresh();
        void show(undefined,0);
        await closed;
        if (valid() && (!parent || parent.open)) return result;
    } finally {
        request?.abort();
        parent?.removeEventListener('close',close);
        ctx.eventSource.removeListener(ctx.eventTypes.CHAT_CHANGED,close);
        dialog.remove();
    }
}
