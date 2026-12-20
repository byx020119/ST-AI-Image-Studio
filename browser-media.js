import { tr } from './i18n.js';
import { validateReference } from './provider-options.js';
// Browser-only image processing. Only the host's standard, account-scoped APIs are used here.
import { getRequestHeaders } from '/script.js';
import { imageUrl } from './ui.js';

const MiB = 1024 * 1024;
const safePart = (s) => typeof s === 'string' && !!s && !s.startsWith('.') && !/[\x00-\x1f/\\]/.test(s);
export async function host(path, body, signal) {
    const response = await fetch(path, {
        method: 'POST',
        headers: getRequestHeaders(),
        signal,
        redirect: 'error',
        body: JSON.stringify(body),
    });
    if (!response.ok) {
        const error = Error(tr('酒馆接口请求失败（{0}）', response.status));
        error.code = response.status;
        throw error;
    }
    return response;
}
async function hash(bytes) {
    if (!crypto.subtle) throw Error(tr('请通过 HTTPS 或 127.0.0.1 使用图片功能。'));
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (x) => x.toString(16).padStart(2, '0')).join('');
}
async function portrait(avatar) {
    if (!safePart(avatar) || !/\.png$/i.test(avatar)) throw Error(tr('角色头像无效。'));
    return '/user/files/ais-portrait-' + (await hash(new TextEncoder().encode(avatar))) + '.jpg';
}
async function picture(ref, signal) {
    let path;
    if (ref.kind === 'portrait') path = await portrait(ref.avatar);
    else if (ref.kind === 'cover' && safePart(ref.avatar) && /\.png$/i.test(ref.avatar))
        path = '/characters/' + encodeURIComponent(ref.avatar);
    else if (['image', 'gallery'].includes(ref.kind)) path = imageUrl(ref.path);
    else throw Error(tr('参考图来源无效。'));
    const response = await fetch(path, { cache: 'no-cache', signal, redirect: 'error', mode: 'same-origin' });
    if (!response.ok) throw Error(tr('参考图读取失败，请重新选择。'));
    const blob = await response.blob();
    if (!blob.size || blob.size > (ref.kind === 'cover' ? 32 : 16) * MiB || !/^image\/(jpeg|png|webp)$/i.test(blob.type))
        throw Error(tr('参考图格式或大小不支持。'));
    const digest = await hash(await blob.arrayBuffer());
    if (ref.digest && ref.digest !== digest) throw Error(tr('参考图已变化，请重新选择。'));
    return { blob, digest, time: Date.parse(response.headers.get('last-modified')) || 0 };
}
// Draw only pixels. Never forward a card's PNG metadata, EXIF, local path or filename.
async function render(blob, limit, signal) {
    const url = URL.createObjectURL(blob),
        img = new Image(),
        canvas = document.createElement('canvas');
    try {
        img.src = url;
        await img.decode();
        if (signal?.aborted) throw Error(tr('已取消'));
        const w = img.naturalWidth,
            h = img.naturalHeight;
        if (!w || !h || w * h > 36000000 || Math.max(w, h) > 16384) throw Error(tr('参考图尺寸过大。'));
        const scale = Math.min(1, limit / Math.max(w, h));
        const width = (canvas.width = Math.max(1, Math.round(w * scale))),
            height = (canvas.height = Math.max(1, Math.round(h * scale)));
        const g = canvas.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, width, height);
        g.drawImage(img, 0, 0, width, height);
        const data = canvas.toDataURL('image/jpeg', limit <= 224 ? 0.82 : 0.94);
        if (!data.startsWith('data:image/jpeg;base64,')) throw Error(tr('参考图转换失败。'));
        return { data, width, height };
    } finally {
        URL.revokeObjectURL(url);
        canvas.width = canvas.height = 0;
    }
}
// Use the same selected file or verified original as generation, never the
// small preview or the card file with its embedded character data.
export async function referenceVisionImage(ref, signal) {
    if (!(ref instanceof Blob) && !/^[a-f0-9]{64}$/.test(ref?.digest)) throw Error(tr('参考图未确认。'));
    const blob = ref instanceof Blob ? ref : (await picture(ref, signal)).blob;
    return (await render(blob, 1920, signal)).data;
}
// Pin any follow-up edit to the original bytes, not the resized JPEG used for vision.
export async function comparisonImage(blob, signal) {
    const digest = crypto.subtle ? await hash(await blob.arrayBuffer()) : '';
    return { digest, image: await referenceVisionImage(blob, signal) };
}
export async function preview(ref, signal) {
    const { blob, digest, time } = await picture(ref, signal);
    return { digest, time, thumbnail: (await render(blob, 224, signal)).data };
}
export function asBlob(data) {
    if (typeof data !== 'string' || data.length > 24 * MiB || !/^data:image\/(jpeg|webp|png);base64,/.test(data))
        throw Error(tr('图片格式或大小不支持。'));
    const [head, b64] = data.split(',');
    const raw = atob(b64),
        bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return new Blob([bytes], { type: head.slice(5, -7) });
}
async function pixels(item, signal) {
    if (typeof item === 'string') return render(asBlob(item), 2048, signal);
    if (!item?.digest) throw Error(tr('参考图未确认。'));
    const { blob } = await picture(item, signal);
    return render(blob, item.kind === 'cover' ? 1536 : 2048, signal);
}
export async function references(job, signal) {
    const { images, cover, reference, appendLocal } = job;
    const local = reference || (cover && { ...cover, kind: 'cover' });
    if (
        (cover && reference) ||
        (images.length && local && appendLocal !== images.length + 1) ||
        (appendLocal != null && (!images.length || !local || appendLocal !== images.length + 1))
    )
        throw Error(tr('参考图来源或编号已变化。'));
    const items = local ? [...images, local] : images;
    if (items.length > 10) throw Error(tr('参考图数量超过限制。'));
    const result = [];
    let size = 0;
    for (const item of items) {
        const { data, width, height } = await pixels(item, signal);
        size += Math.ceil(data.length * 0.75);
        if (size > 12 * MiB) throw Error(tr('参考图转换后超过 12 MiB，请减少图片。'));
        validateReference(job, width, height);
        result.push(data);
    }
    return result;
}
async function profile(avatar, signal) {
    const path = await portrait(avatar);
    const check = await (await host('/api/files/verify', { urls: [path] }, signal)).json();
    if (check[path] === false) return null;
    if (check[path] !== true) throw Error(tr('无法核对角色专属图。'));
    return preview({ kind: 'portrait', avatar }, signal);
}
const saving = new Set();
export async function referenceAction(body, signal) {
    const { action, avatar, reference, upload, expected } = body;
    if (action === 'preview') return preview(reference, signal);
    if (action === 'profile') return profile(avatar, signal);
    if (!['save', 'remove'].includes(action) || saving.has(avatar)) throw Error(tr('专属图正在保存，请稍后再试。'));
    saving.add(avatar);
    try {
        const path = await portrait(avatar);
        const data = action === 'save' ? (await pixels(upload || reference, signal)).data : null;
        const old = await profile(avatar, signal);
        if ((old?.digest ?? null) !== expected) throw Error(tr('专属图已变化，请重新打开。'));
        if (action === 'remove') {
            if (old) await host('/api/files/delete', { path }, signal);
            return null;
        }
        await host('/api/files/upload', { name: path.split('/').pop(), data: data.split(',')[1] }, signal);
        const saved = await profile(avatar, signal);
        if (!saved || saved.digest !== (await hash(await asBlob(data).arrayBuffer()))) throw Error(tr('专属图保存未确认。'));
        return saved;
    } finally {
        saving.delete(avatar);
    }
}
async function mapLimit(items, limit, fn) {
    const out = [];
    let next = 0;
    await Promise.all(
        Array.from({ length: Math.min(limit, items.length) }, async () => {
            while (next < items.length) {
                const i = next++;
                out[i] = await fn(items[i]);
            }
        }),
    );
    return out;
}
// Load one original on demand. Use these exact bytes for the viewer and its actions.
export async function galleryOriginal(row, signal) {
    const { blob, digest, time } = await picture({ kind: 'gallery', path: row.path, digest: row.digest }, signal);
    const thumbnail = row.thumbnail || (await render(blob, 224, signal)).data;
    return { blob, digest, time, thumbnail };
}

export const galleryPageSize = 9;
export async function galleryDigest(ref, signal) {
    return (await picture(ref, signal)).digest;
}
export async function folderFiles(folder, signal) {
    if (!safePart(folder)) throw Error();
    const files = await (await host('/api/images/list', { folder, sortField: 'date', sortOrder: 'desc' }, signal)).json();
    if (!Array.isArray(files) || files.some(f => typeof f !== 'string')) throw Error();
    return files;
}
export async function gallery({ preferred, fallback, folder, page, cleared = [] }, signal) {
    const folders = (await (await host('/api/images/folders', {}, signal)).json()).filter(safePart);
    const choices = [preferred, fallback].filter(safePart);
    const currentFolder = choices.find((x) => folders.includes(x)) || choices[0] || null;
    const target = folder === undefined ? currentFolder : folder;
    // The stock list endpoint creates missing directories. Never ask it for a virtual folder.
    // Stock hosts can unlink files, not directories. Suppress only galleries
    // explicitly cleared here, and automatically show them again on refill.
    const hidden = new Set();
    const selected = folders.filter(name => target === null || name === target || cleared.includes(name));
    const rows = (
        await mapLimit(selected, 3, async (name) => {
            const files = await folderFiles(name, signal);
            if (!files.length && cleared.includes(name)) hidden.add(name);
            if (target !== null && name !== target) return [];
            return files
                .filter((f) => safePart(f) && /\.(png|jpe?g|webp)$/i.test(f))
                .map((f) => ({ folder: name, path: `/user/images/${name}/${f}` }));
        })
    ).flat();
    const total = rows.length,
        pages = Math.max(1, Math.ceil(total / galleryPageSize));
    page = Math.max(0, Math.min(page || 0, pages - 1));
    const start = page * galleryPageSize;
    const items = await mapLimit(rows.slice(start, start + galleryPageSize), 2, async (item) => {
        if (signal.aborted) throw Error(tr('已取消'));
        try {
            return { ...item, ...(await preview({ kind: 'gallery', path: item.path }, signal)) };
        } catch {
            return { ...item, unavailable: true };
        }
    });
    // Snapshot the folder order. Off-page entries contain paths only, not prefetched images.
    rows.splice(start, items.length, ...items);
    return { folders: folders.filter(name => !hidden.has(name)), currentFolder, folder: target, page, pages, total, items, rows };
}
