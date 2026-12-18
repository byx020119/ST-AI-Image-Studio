import { recipeOf } from './messages.js';
import { host, preview } from './browser-media.js';
import { imageUrl } from './ui.js';

function local(item) {
    if (item?.source !== 'generated' || !recipeOf(item) || typeof item.url !== 'string') throw Error();
    imageUrl(item.url); // Accept only a local image in the gallery, not a URL or an account file.
    if (/[\x00-\x1f]/.test(item.url)) throw Error();
    return '/' + item.url.replace(/^\//, '');
}
function referenced(rows, path) {
    const raw = path.slice(1);
    const forms = [raw, encodeURI(raw), raw.split('/').map(encodeURIComponent).join('/'), encodeURIComponent(raw)];
    return rows.some((row) => {
        const text = JSON.stringify(row);
        return forms.some((form) => text.includes(JSON.stringify(form).slice(1, -1)));
    });
}
function listing(list) {
    if (!Array.isArray(list)) throw Error();
    return JSON.stringify(list.map((x) => JSON.stringify([x.avatar, x.group, x.file_name, x.chat_items, x.file_size, x.last_mes])).sort());
}
// A stock host ignores onlyIfUnused. Check the current save and every other visible
// chat (including groups, branches and swipe_info) before asking it to unlink anything.
export async function removeUnused(c, items, same, galleryRef = null) {
    const controller = new AbortController(),
        timer = setTimeout(() => controller.abort(), 45000);
    const result = { removed: 0, shared: 0, failed: 0 };
    const paths = new Map();
    const check = () => {
        if (!same() || controller.signal.aborted) throw Error();
    };
    const post = async (api, body) => {
        check();
        return (await host(api, body, controller.signal)).json();
    };
    const retain = (rows) => {
        for (const path of paths.keys())
            if (referenced(rows, path)) {
                paths.delete(path);
                result.shared++;
            }
    };
    try {
        if (galleryRef) {
            if (items.length || galleryRef.kind !== 'gallery' || !/^[a-f0-9]{64}$/.test(galleryRef.digest)) throw Error();
            imageUrl(galleryRef.path);
            paths.set(galleryRef.path, galleryRef.path);
        } else for (const item of items) paths.set(local(item), item.url);
        retain(c.chat);
        if (!paths.size) return result;
        const id = String(c.getCurrentChatId() || ''),
            avatar = c.characters[c.characterId]?.avatar,
            group = c.groupId;
        if (!galleryRef && (!id || (!group && !avatar))) throw Error();
        const list = await post('/api/chats/recent', {});
        const before = listing(list);
        const active = (x) => x.file_id === id && (group ? String(x.group) === String(group) : !x.group && x.avatar === avatar);
        if (!galleryRef && !list.some(active)) throw Error();
        let cursor = 0;
        const worker = async () => {
            while (paths.size && cursor < list.length) {
                const entry = list[cursor++];
                if (!entry.file_id || entry.file_name !== entry.file_id + '.jsonl' || !Number.isInteger(entry.chat_items)) throw Error();
                if (!entry.group && !entry.avatar) throw Error();
                const rows = entry.group
                    ? await post('/api/chats/group/get', { id: entry.file_id })
                    : await post('/api/chats/get', { avatar_url: entry.avatar, file_name: entry.file_id });
                if (!Array.isArray(rows) || rows.length !== entry.chat_items + 1) throw Error();
                if (!galleryRef && active(entry) && rows.length !== c.chat.length + 1) throw Error();
                retain(rows);
            }
        };
        await Promise.all([worker(), worker(), worker()]);
        if (!paths.size) return result;
        if (before !== listing(await post('/api/chats/recent', {}))) throw Error();
        if (galleryRef) await preview(galleryRef, controller.signal);
        for (const [path, original] of paths) {
            check();
            if (referenced(c.chat, path)) {
                result.shared++;
                continue;
            }
            try {
                await host('/api/images/delete', { path, onlyIfUnused: true }, controller.signal);
            } catch (e) {
                if (e.code === 409) {
                    result.shared++;
                    continue;
                }
                if (e.code !== 404) {
                    result.failed++;
                    continue;
                }
            }
            result.removed++;
            await c.eventSource.emit(c.eventTypes.MEDIA_ATTACHMENT_DELETED, original, true);
        }
        return result;
    } finally {
        clearTimeout(timer);
        controller.abort();
    }
}
