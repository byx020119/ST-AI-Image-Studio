import { tr } from './i18n.js';
// Plaintext, account-scoped file. Never include tokens in settings, logs, URLs, or recipes.
import { accountsEnabled, getCurrentUserHandle } from '/scripts/user.js';
import { host } from './browser-media.js';

const name = 'ais-api-keys-v1.bin';
const path = '/user/files/' + name;
const limit = 131072;
const valid = (value) => typeof value === 'string' && /^[!-~]{8,1024}$/.test(value);
const readError = tr('无法读取已存密钥，请检查酒馆连接后重试。');
const stale = tr('服务器密钥已变化，请刷新页面再操作。');

async function timed(fn) {
    const c = new AbortController(),
        timer = setTimeout(() => c.abort(), 15000);
    try {
        return await fn(c.signal);
    } finally {
        clearTimeout(timer);
    }
}
async function read(signal, known = false) {
    if (!known) {
        const exists = (await (await host('/api/files/verify', { urls: [path] }, signal)).json())[path];
        if (exists === false) return null;
        if (exists !== true) throw Error(readError);
    }
    const res = await fetch(path, { mode: 'same-origin', cache: 'no-store', redirect: 'error', signal });
    if (!res.ok || Number(res.headers.get('content-length')) > limit) throw Error(readError);
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength > limit) throw Error(readError);
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}
function encode(text) {
    const bytes = new TextEncoder().encode(text);
    if (bytes.length > limit) throw Error(tr('已存密钥过多，请先删除不用的密钥。'));
    let raw = '';
    for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(raw);
}
export function credentialFile() {
    const user = getCurrentUserHandle();
    let file,
        entries = new Map(),
        busy = false;
    const current = () => user === getCurrentUserHandle();
    async function run(fn) {
        if (!current()) throw Error(tr('账户已更换，请刷新酒馆。'));
        if (busy) throw Error(tr('正在处理密钥，请稍候。'));
        busy = true;
        try {
            return await fn();
        } finally {
            busy = false;
        }
    }
    return {
        status: () => ({ loaded: file !== undefined, busy }),
        lookup: (slot) => (current() ? entries.get(slot) : undefined),
        load: () =>
            run(async () => {
                try {
                    const text = await timed(read);
                    const list = text === null ? [] : JSON.parse(text);
                    if (!current() || !Array.isArray(list)) throw Error();
                    const parsed = new Map(list);
                    if (parsed.size !== list.length) throw Error();
                    for (const [slot, value] of parsed) if (JSON.parse(slot)[0] !== user || !valid(value)) throw Error();
                    entries = parsed;
                    file = text;
                } catch {
                    entries.clear();
                    file = undefined;
                    throw Error(readError);
                }
            }),
        write: (slot, value) =>
            run(async () => {
                if (file === undefined) throw Error(readError);
                if (JSON.parse(slot)[0] !== user || (value !== null && !valid(value))) throw Error(tr('请检查密钥格式。'));
                const next = new Map(entries);
                if (value === null) {
                    if (!next.delete(slot)) throw Error(tr('此服务商没有已保存的密钥。'));
                } else next.set(slot, value);
                const text = next.size ? JSON.stringify([...next]) : null;
                const data = text === null ? null : encode(text);
                const commit = () =>
                    timed(async (signal) => {
                        try {
                            if (accountsEnabled) {
                                const profile = await fetch('/api/users/me', {
                                    mode: 'same-origin',
                                    cache: 'no-store',
                                    redirect: 'error',
                                    signal,
                                });
                                if (!profile.ok || (await profile.json()).handle !== user) throw Error();
                            }
                            if ((await read(signal)) !== file || !current()) throw Error(stale);
                            if (text === null) await host('/api/files/delete', { path }, signal);
                            else await host('/api/files/upload', { name, data }, signal);
                            if ((await read(signal)) !== text || !current()) throw Error();
                        } catch (e) {
                            file = undefined;
                            entries.clear();
                            throw Error(e?.message === stale ? stale : tr('密钥写入未确认，请检查连接并重新读取。'));
                        }
                    });
                if (globalThis.navigator?.locks?.request) await navigator.locks.request(name + ':' + user, commit);
                else await commit();
                file = text;
                entries = next;
            }),
        async verify(slot, value, optional = false) {
            try {
                if (
                    busy ||
                    file === undefined ||
                    (!optional && !value) ||
                    (await timed((signal) => read(signal, file !== null))) !== file ||
                    !current() ||
                    entries.get(slot) !== value ||
                    busy
                )
                    throw Error();
            } catch {
                throw Error(tr('无法确认服务器密钥，未提交。请检查连接并刷新页面。'));
            }
        },
    };
}
