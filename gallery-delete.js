import { recipeOf } from './messages.js';
import { host, preview, folderFiles, galleryDigest } from './browser-media.js';
import { imageUrl } from './ui.js';

function local(item) {
    if (item?.source !== 'generated' || !recipeOf(item) || typeof item.url !== 'string') throw Error();
    imageUrl(item.url); // Accept only a local image in the gallery, not a URL or an account file.
    if (/[\x00-\x1f]/.test(item.url)) throw Error();
    return '/' + item.url.replace(/^\//, '');
}
function referenced(text, path) {
    const raw = path.slice(1);
    const forms = [raw, encodeURI(raw), raw.split('/').map(encodeURIComponent).join('/'), encodeURIComponent(raw)];
    return forms.some((form) => text.includes(JSON.stringify(form).slice(1, -1)));
}
function listing(list) {
    if (!Array.isArray(list)) throw Error();
    return JSON.stringify(list.map((x) => JSON.stringify([x.avatar, x.group, x.file_name, x.chat_items, x.file_size, x.last_mes])).sort());
}
// /recent lists only existing cards. Check the matching chat directory and
// saved gallery mappings too: deleting a card need not delete its chat files.
async function inventory(post, c, folder) {
    const list = await post('/api/chats/recent', {});
    if (!Array.isArray(list)) throw Error();
    if (!folder) return list;
    const avatars = new Set([folder + '.png']);
    for (const [avatar, name] of Object.entries(c.extensionSettings?.gallery?.folders || {})) {
        if (name === folder && /^[^./\\][^/\\]*\.png$/i.test(avatar)) avatars.add(avatar);
    }
    for (const avatar of avatars) {
        const saved = await post('/api/chats/search', { avatar_url: avatar, query: '' });
        if (!Array.isArray(saved)) throw Error();
        for (const entry of saved) {
            if (!entry.file_name || !Number.isInteger(entry.message_count)) throw Error();
            const known = list.find((x) => x.avatar === avatar && x.file_id === entry.file_name);
            if (known && known.chat_items !== entry.message_count) throw Error();
            if (!known)
                list.push({
                    ...entry,
                    avatar,
                    file_id: entry.file_name,
                    file_name: entry.file_name + '.jsonl',
                    chat_items: entry.message_count,
                });
        }
    }
    return list;
}

async function checkFolder(batch, post, signal) {
    const { folder, rows } = batch;
    if (typeof folder !== 'string' || !folder || folder.startsWith('.') || /[\x00-\x1f/\\]/.test(folder) || !Array.isArray(rows))
        throw Error();
    const folders = await post('/api/images/folders', {});
    if (!Array.isArray(folders) || !folders.includes(folder)) throw Error();
    const files = await folderFiles(folder, signal);
    const paths = new Set(
        files.filter((f) => /\.(?:jpe?g|webp|png)$/i.test(f) && !f.startsWith('.')).map((f) => `/user/images/${folder}/${f}`),
    );
    if (paths.size !== rows.length || (!rows.length && files.length)) throw Error();
    for (const row of rows) {
        if (row.folder !== folder || !paths.delete(row.path) || /[\x00-\x1f]/.test(row.path)) throw Error();
        imageUrl(row.path);
    }
}

// A stock host ignores onlyIfUnused. Check the current save and every other visible
// chat (including groups, branches and swipe_info) before asking it to unlink anything.
export async function removeUnused(c, items, same, galleryRef = null) {
    const batch = galleryRef?.kind === 'folder' ? galleryRef : null;
    const controller = new AbortController(),
        timer = setTimeout(() => controller.abort(), batch ? 600000 : 45000);
    const cancel = () => controller.abort();
    batch?.signal.addEventListener('abort', cancel, { once: true });
    const references = new Map();
    const result = { removed: 0, shared: 0, failed: 0 };
    const paths = new Map();
    const check = () => {
        if (!same() || controller.signal.aborted || batch?.signal.aborted) throw Error();
    };
    const post = async (api, body) => {
        check();
        return (await host(api, body, controller.signal)).json();
    };
    const retain = (rows) => {
        const text = JSON.stringify(rows);
        for (const path of paths.keys())
            if (referenced(text, path)) {
                paths.delete(path);
                result.shared++;
            }
    };
    try {
        if (batch) {
            if (items.length) throw Error();
            await checkFolder(batch, post, controller.signal);
            for (const row of batch.rows) {
                if (row.unavailable) {
                    result.failed++;
                    continue;
                }
                paths.set(row.path, row.path);
                references.set(row.path, { kind: 'gallery', path: row.path, digest: row.digest });
            }
        } else if (galleryRef) {
            if (items.length || galleryRef.kind !== 'gallery' || !/^[a-f0-9]{64}$/.test(galleryRef.digest)) throw Error();
            imageUrl(galleryRef.path);
            paths.set(galleryRef.path, galleryRef.path);
        } else for (const item of items) paths.set(local(item), item.url);
        retain([c.chat, c.chatMetadata]);
        if (!paths.size) return result;
        const id = String(c.getCurrentChatId() || ''),
            avatar = c.characters[c.characterId]?.avatar,
            group = c.groupId;
        if (!galleryRef && (!id || (!group && !avatar))) throw Error();
        const list = await inventory(post, c, batch?.folder);
        const before = listing(list);
        const active = (x) => x.file_id === id && (group ? String(x.group) === String(group) : !x.group && x.avatar === avatar);
        if (!galleryRef && !list.some(active)) throw Error();
        let cursor = 0;
        const worker = async () => {
            while (paths.size && cursor < list.length) {
                const entry = list[cursor++];
                if (!entry.file_id || entry.file_name !== entry.file_id + '.jsonl' || !Number.isInteger(entry.chat_items)) throw Error();
                if (!entry.group && !entry.avatar && !(batch && entry.avatar === undefined)) throw Error();
                const rows = entry.group
                    ? await post('/api/chats/group/get', { id: entry.file_id })
                    : await post('/api/chats/get', { avatar_url: entry.avatar ?? '', file_name: entry.file_id });
                if (!Array.isArray(rows) || rows.length !== entry.chat_items + 1) throw Error();
                if (!galleryRef && active(entry) && rows.length !== c.chat.length + 1) throw Error();
                retain(rows);
            }
        };
        await Promise.all([worker(), worker(), worker()]);
        if (!paths.size) return result;
        if (batch) {
            let done = 0;
            for (const path of paths.keys()) {
                check();
                batch.progress('check', ++done, paths.size);
                const ref = references.get(path);
                ref.digest = await galleryDigest(ref, controller.signal);
                if (!/^[a-f0-9]{64}$/.test(ref.digest)) throw Error();
            }
            await checkFolder(batch, post, controller.signal);
        }
        if (before !== listing(await inventory(post, c, batch?.folder))) throw Error();
        if (galleryRef && !batch) await preview(galleryRef, controller.signal);
        let done = 0;
        for (const [path, original] of paths) {
            check();
            if (batch) {
                batch.progress('remove', ++done, paths.size);
                const ref = references.get(path);
                if (ref.digest !== (await galleryDigest(ref, controller.signal))) throw Error();
                check();
            }
            if (referenced(JSON.stringify([c.chat, c.chatMetadata]), path)) {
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
            batch?.deleted.add(path);
            await c.eventSource.emit(c.eventTypes.MEDIA_ATTACHMENT_DELETED, original, true);
        }
        return result;
    } finally {
        clearTimeout(timer);
        batch?.signal.removeEventListener('abort', cancel);
        controller.abort();
    }
}
