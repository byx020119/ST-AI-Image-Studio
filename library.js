import { tr } from './i18n.js';
import { isGenerating } from '/script.js';
import { SCROLL_BEHAVIOR } from '/scripts/constants.js';
import { modal, context, currentChat, warn } from './ui.js';
import { galleryLabel, manualRefs, setManualRefs } from './gallery-picker.js';
import { folderFiles, galleryOriginal } from './browser-media.js';
import { referenceRequest } from './image-actions.js';
import { recipeOf, removableIllustration, syncDeletedMedia, isIllustrationOnly } from './messages.js';
import { reviewBusy } from './review.js';
import { checkImage, describe } from './vision.js';
import { galleryPrompt } from './prompt-check.js';
import { removeUnused } from './gallery-delete.js';

function bindNavigation(dialog, stage, move) {
    let start;
    stage.onpointerdown = (e) => {
        start = null;
        if (!e.isPrimary || e.button !== 0 || !e.isTrusted) return;
        stage.setPointerCapture(e.pointerId);
        start = { id: e.pointerId, x: e.clientX, y: e.clientY };
    };
    // Claim only horizontal drags, not page scrolling or a two-finger zoom. A
    // native fling can otherwise swallow the next tap on a navigation button.
    stage.addEventListener('touchmove', (e) => {
        if (!start || !e.cancelable || e.touches.length !== 1) return;
        const touch = e.touches[0];
        if (Math.abs(touch.clientX - start.x) > 1.5 * Math.abs(touch.clientY - start.y)) e.preventDefault();
    }, { passive: false });
    stage.onpointercancel = stage.onlostpointercapture = () => { start = null; };
    stage.onpointerup = (e) => {
        if (!start || start.id !== e.pointerId || !e.isTrusted) return;
        const dx = e.clientX - start.x, dy = e.clientY - start.y;
        start = null;
        if (Math.abs(dx) >= 42 && Math.abs(dx) > 1.5 * Math.abs(dy)) move(dx < 0 ? 1 : -1);
    };
    dialog.addEventListener('keydown', (e) => {
        if (!e.isTrusted || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        move(e.key === 'ArrowRight' ? 1 : -1);
    });
}

export async function manage(rows, index, valid) {
    const d = modal(
        tr('图库原图'),
        `<div class="ais-photo" data-swipe-ignore="true"><img alt="${tr('图库原图')}" data-swipe-ignore="true" draggable="false" hidden></div>
        <div class="ais-nav"><button data-do="prev" aria-label="${tr('上一张')}">‹</button><span aria-live="polite"></span><button data-do="next" aria-label="${tr('下一张')}">›</button></div>
        <small role="status"></small><button data-do="retry" hidden>${tr('重试')}</button>
        <div class="ais-grid"><button data-do="pick" class="ais-primary">${tr('下次参考')}</button><button data-do="pin">${tr('设为角色专属')}</button><button data-do="vision">${tr('识图')}</button><button data-do="check">${tr('成图核对')}</button><button data-do="delete" class="ais-danger">${tr('删除原图')}</button></div>`,
    );
    d.classList.add('ais-viewer');
    const status = d.querySelector('small'), photo = d.querySelector('img'), counter = d.querySelector('.ais-nav span');
    const button = name => d.querySelector(`[data-do="${name}"]`);
    const controls = d.querySelectorAll('.ais-grid button');
    const c = context(), avatar = c.characters[c.characterId]?.avatar;
    button('pin').hidden = !avatar || !!c.groupId;
    d.querySelector('.ais-nav').hidden = rows.length < 2;
    let action, correction, active, request, url, busy = false;
    const live = () => d.open && valid();
    function update() {
        controls.forEach(b => { b.disabled = busy || !active; });
        button('prev').disabled = busy || index === 0;
        button('next').disabled = busy || index === rows.length - 1;
        counter.textContent = `${index + 1} / ${rows.length}`;
    }
    function release() {
        request?.abort();
        active = null;
        photo.hidden = true;
        photo.removeAttribute('src');
        if (url) URL.revokeObjectURL(url);
        url = null;
    }
    async function move(delta) {
        if (!live() || busy || index + delta < 0 || index + delta >= rows.length) return;
        release();
        index += delta;
        const row = rows[index], controller = request = new AbortController();
        const current = () => request === controller && live();
        const timer = setTimeout(() => controller.abort(), 35000);
        status.textContent = tr('正在读取本地图片…');
        button('retry').hidden = true;
        update();
        try {
            const { blob, digest, thumbnail, time } = await galleryOriginal(row, controller.signal);
            if (!current()) return;
            photo.src = url = URL.createObjectURL(blob);
            await photo.decode();
            if (!current()) return;
            if (controller.signal.aborted) throw Error(tr('图片不可用'));
            row.digest = digest;
            const reference = { kind: 'gallery', path: row.path, digest };
            const name = tr('图库 · ') + galleryLabel({ folder: row.folder, time });
            active = { item: { name, thumbnail, reference }, blob };
            photo.hidden = false;
            status.textContent = '';
            update();
        } catch (error) {
            if (!current()) return;
            status.textContent = controller.signal.aborted ? tr('图片不可用') : error.message || tr('图片不可用');
            button('retry').hidden = false;
        } finally {
            clearTimeout(timer);
        }
    }
    bindNavigation(d, d.querySelector('.ais-photo'), move);
    d.onclick = async (e) => {
        const b = e.target.closest('button');
        if (!b || b.disabled || !e.isTrusted || busy || !live()) return;
        if (b.dataset.do === 'prev') return move(-1);
        if (b.dataset.do === 'next') return move(1);
        if (b.dataset.do === 'retry') return move(0);
        if (!active) return;
        const { item, blob } = active, ref = item.reference, path = ref.path;
        busy = true;
        update();
        try {
            switch (b.dataset.do) {
                case 'pick':
                    if (setManualRefs([item])) {
                        action = 'close';
                        d.close();
                        toastr.info(tr('已选择下次绘图参考。'));
                    }
                    break;
                case 'vision':
                    await describe({ blob, source: 'generated' }, live);
                    break;
                case 'check': {
                    const title = galleryPrompt(c.chat, path);
                    const samePrompt = () => title === galleryPrompt(context().chat, path);
                    const current = () => live() && active?.item === item && samePrompt();
                    const edit = await checkImage({ blob, title }, current);
                    if (edit && current() && edit.digest === ref.digest) {
                        correction = { ...edit, path, samePrompt };
                        action = 'edit';
                        d.close();
                    }
                    break;
                }
                case 'delete': {
                    if (deleting || reviewBusy() || isGenerating()) {
                        status.textContent = tr('请等当前任务结束再删除。');
                        return;
                    }
                    if (!confirm(tr('从图库永久删除这张原图？此操作不可撤销。聊天或分支仍在使用的图片会保留。'))) return;
                    deleting = true;
                    status.textContent = tr('正在核对聊天存档…');
                    try {
                        const r = await removeUnused(c, [], () => d.open && valid(), ref);
                        if (r.shared) status.textContent = tr('这张图仍被聊天或分支引用。请先从相应消息移除图片。');
                        else if (!r.removed) status.textContent = tr('删除未确认，请重新打开图库核对。');
                        else {
                            const refs = manualRefs();
                            if (refs.some((x) => x.reference?.path === path)) setManualRefs(refs.filter((x) => x.reference?.path !== path));
                            action = 'reload';
                            d.close();
                            toastr.success(tr('已从图库删除原图。'));
                        }
                    } catch {
                        status.textContent = tr('无法确认存档或原图已变化，请重新打开图库核对。');
                    } finally {
                        deleting = false;
                    }
                    break;
                }
                case 'pin': {
                    if (!avatar || c.groupId) return;
                    const old = await referenceRequest({ action: 'profile', avatar });
                    if (!d.open || !valid() || !confirm(tr('将这张图{0}「{1}」的专属参考图？', old ? tr('替换为') : tr('保存为'), c.name2))) return;
                    await referenceRequest({ action: 'save', avatar, reference: ref, expected: old?.digest ?? null });
                    status.textContent = tr('专属参考图已保存。');
                    break;
                }
            }
        } catch (err) {
            status.textContent = err.message;
        } finally {
            busy = false;
            update();
        }
    };
    try {
        d.showModal();
        void move(0);
        await new Promise((r) => (d.onclose = r));
        return { action, index, correction };
    } finally {
        release();
        d.remove();
    }
}

let deleting = false;
export const deletionBusy = () => deleting;

export async function removeGallery(folder, rows, valid) {
    if (!folder || !valid()) return;
    if (deleting || reviewBusy() || isGenerating()) {
        toastr.info(tr('请等当前任务结束再删除。'));
        return;
    }
    const c = context();
    const d = modal(tr('删除图库'), `<p class="ais-folder-name"></p><small role="status"></small>
        <div class="ais-row"><button type="button" data-do="cancel">${tr('取消')}</button>
        <button type="button" data-do="remove-folder" class="ais-danger">${tr('确认删除')}</button></div>`);
    const submit = d.querySelector('[data-do=remove-folder]'), cancel = d.querySelector('[data-do=cancel]'), status = d.querySelector('small');
    d.querySelector('p').textContent = tr('文件夹：{0}', folder);
    status.textContent = rows.length ? tr('共 {0} 张（包含其他页及非本扩展的图片）。将永久删除未被引用的 JPG、PNG、WebP 原图，无法撤销。聊天、分支仍在用的图片会保留。核对原图可能消耗流量。', rows.length)
        : tr('从列表移除这个空图库？存入新图片后会重新显示。');
    const controller = new AbortController(), deleted = new Set();
    const live = () => d.open && valid() && !reviewBusy() && !isGenerating();
    const progress = (stage, n, total) => {
        status.textContent = stage === 'check' ? tr('核对原图 {0} / {1}', n, total) : tr('正在删除 {0} / {1}', n, total);
    };
    let task;
    const run = async () => {
        submit.disabled = true;
        cancel.textContent = tr('停止');
        status.textContent = tr('正在核对聊天存档…');
        try {
            const result = await removeUnused(c, [], live, { kind:'folder', folder, rows, signal:controller.signal, deleted, progress });
            if (!live()) throw Error();
            const empty = !result.shared && !result.failed && !(await folderFiles(folder, controller.signal)).length;
            if (!live()) throw Error();
            if (empty) {
                const settings = c.extensionSettings.aiImageStudio;
                const cleared = Array.isArray(settings.clearedGalleries) ? settings.clearedGalleries : [];
                settings.clearedGalleries = [...new Set([...cleared, folder])];
                c.saveSettingsDebounced();
            }
            const message = empty ? tr('图库已移除，已清理 {0} 张原图。', result.removed)
                : tr('已清理 {0} 张，引用中 {1} 张，未确认 {2} 张。其余文件保留。',result.removed,result.shared,result.failed);
            return { empty, message };
        } catch {
            return { empty:false, message:tr('已停止，确认清理 {0} 张。请重新核对图库和存档。', deleted.size) };
        } finally {
            if (deleted.size && valid()) {
                const refs = manualRefs();
                if (refs.some(x => deleted.has(x.reference?.path))) setManualRefs(refs.filter(x => !deleted.has(x.reference?.path)));
            }
            if (d.open) d.close();
        }
    };
    deleting = true;
    try {
        cancel.onclick = () => d.close();
        submit.onclick = event => {
            if (event.isTrusted && !task && live()) task = run();
        };
        d.showModal();
        await new Promise(resolve => d.onclose = resolve);
        controller.abort();
        return await task;
    } finally {
        deleting = false;
        d.remove();
    }
}

async function detach(row, id, index, whole) {
    if (deleting || reviewBusy() || isGenerating()) return toastr.info(tr('请等当前任务结束再删除。'));
    const same = currentChat(),
        c = context(),
        swipe = row.swipe_id,
        original = row.extra.media.slice();
    const urls = original.map((x) => x.url);
    const onlyIllustrations = original.every((x) => recipeOf(x) && x.source === 'generated');
    const d = modal(
        whole ? tr('删除整条插画？') : tr('移除这张图片？'),
        `<small>${removableIllustration(row) ? tr('删完最后一张图会同时移除独立插画消息。') : tr('保留消息正文。')}${tr('其他存档或分支仍在使用的图片会保留。')}</small>
        <label class="ais-check"><input type="checkbox" id="ais-delete-original" checked>${tr('同时从图库删除原图（不可撤销）')}</label>
        <div class="ais-row"><button class="ais-danger" data-do="yes">${tr('确认移除')}</button><button class="ais-danger" data-do="all" hidden>${tr('全部移除')}</button><button data-do="no">${tr('取消')}</button></div>`,
    );
    d.querySelector('[data-do=all]').hidden = whole || original.length < 2 || !onlyIllustrations;
    d.onclick = (e) => {
        const action = e.target.closest('button')?.dataset.do;
        if (e.isTrusted && action) d.close(action);
    };
    deleting = true;
    try {
        d.showModal();
        await new Promise((r) => (d.onclose = r));
        if (!['yes', 'all'].includes(d.returnValue) || !same() || isGenerating() || reviewBusy()) return;
        const x = row.extra,
            media = x.media,
            all = whole || d.returnValue === 'all';
        if (
            c.chat[id] !== row ||
            row.swipe_id !== swipe ||
            media?.length !== original.length ||
            original.some((v, i) => v !== media[i] || urls[i] !== media[i]?.url) ||
            (all && !onlyIllustrations)
        )
            return;
        const selected = (all ? original : [original[index]]).map((x) => ({ ...x }));
        const syncGallery = d.querySelector('#ais-delete-original').checked;
        const standalone = removableIllustration(row);
        if (whole && !standalone) return;
        if (standalone && (all || media.length === 1)) {
            await c.deleteMessage(id, undefined, false, false);
            if (!same() || c.chat.includes(row)) return;
        } else {
            const single = isIllustrationOnly(row),
                active = x.media_index ?? 0;
            media.splice(all ? 0 : index, selected.length);
            x.media_index = Math.max(0, Math.min(media.length - 1, active - Number(index <= active)));
            syncDeletedMedia(row, single, selected);
            if (single) c.updateMessageBlock(id, row);
            else c.appendMediaToMessage(row, $(`#chat .mes[mesid="${id}"]`), SCROLL_BEHAVIOR.KEEP);
        }
        if (!same()) return;
        try {
            await c.saveChat();
            if (!syncGallery) return toastr.info(tr('仅从聊天移除，图库原图保留。'));
            const { removed, shared, failed } = await removeUnused(c, selected, same);
            if (shared) toastr.info(tr('仍有消息、存档或分支引用，已保留对应原图。'));
            if (removed) toastr.success(tr('已同步清理 {0} 张图库原图。', removed));
            if (failed) toastr.warning(tr('部分原图删除未确认，请在图库核对。'));
        } catch {
            toastr.warning(tr('无法确认存档或图库删除结果，请检查聊天与图库。'));
        }
    } finally {
        deleting = false;
        d.remove();
    }
}

// Only handle attachments owned by this extension. Native media/SD buttons keep their original handlers.
export function guardDeletion(chat) {
    chat.addEventListener(
        'click',
        (e) => {
            const button = e.target.closest('.mes_media_delete,.mes_edit_delete');
            if (!button || button.closest('.mes_text')) return;
            const id = Number(button.closest('.mes[mesid]')?.getAttribute('mesid')),
                row = context().chat[id];
            const whole = button.matches('.mes_edit_delete');
            const index = whole ? 0 : Number(button.closest('.mes_img_container[data-index]')?.dataset.index);
            const item = row?.extra?.media?.[index];
            if (!recipeOf(item) || item.source !== 'generated' || (whole && !removableIllustration(row))) return;
            e.preventDefault();
            e.stopImmediatePropagation();
            if (e.isTrusted) detach(row, id, index, whole).catch(warn);
        },
        true,
    );
}
