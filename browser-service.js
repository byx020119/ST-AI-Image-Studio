import { english, tr } from './i18n.js';
import { errorPayload, ProviderFailure, taskLabel } from './provider-errors.js';
import { SECRET_KEYS, secret_state } from '/scripts/secrets.js';
import { getBase64Async } from '/scripts/utils.js';
import { getCurrentUserHandle } from '/scripts/user.js';
import { asBlob, references, host } from './browser-media.js';
import { marketOptions, maxReferences, requiresPublicRefs } from './provider-options.js';
export { marketOptions };
import { credentialFile } from './credentials.js';
import { routerPayload } from './openrouter-images.js';
import { checkUnits } from './controlnet.js';
import { isLocal, localBase, LocalError, discoverLocal, localParams, webuiPayload, runComfy } from './local-images.js';

const endpoints = {
    apimart: 'https://api.apimart.ai/v1',
    openai: 'https://api.openai.com/v1',
    deepseek: 'https://api.deepseek.com',
    openrouter: 'https://openrouter.ai/api/v1',
};
const nativeVision = { deepseek: SECRET_KEYS.DEEPSEEK, openai: SECRET_KEYS.OPENAI, openrouter: SECRET_KEYS.OPENROUTER };
const credentials = credentialFile();
export const loadCredentials = credentials.load;
export const credentialStatus = credentials.status;
export function changeCredential(kind, route, value) {
    return credentials.write(destination(kind, route).slot, value);
}
function destination(kind, route) {
    const { provider, baseUrl } = route;
    let base;
    if (kind === 'image' && isLocal(provider)) {
        base = localBase(provider, baseUrl);
    } else if (provider === 'custom') {
        if (
            typeof baseUrl !== 'string' ||
            !/^https:\/\/[a-z\d.-]+(?:\/[\w.~-]+)*\/?$/i.test(baseUrl) ||
            baseUrl.split('/').some((s) => s === '.' || s === '..')
        )
            throw Error(tr('请先填写正确的 HTTPS 接口根地址。'));
        const u = new URL(baseUrl);
        if (!u.hostname.includes('.') || /^[\d.]+$/.test(u.hostname) || /\.(?:local|localhost)?$/.test(u.hostname))
            throw Error(tr('请先填写可信 HTTPS 域名。'));
        base = u.origin + (u.pathname === '/' ? '/v1' : u.pathname.replace(/\/$/, ''));
    } else {
        if (!Object.hasOwn(endpoints, provider) || baseUrl !== undefined) throw Error(tr('请选择有效服务商。'));
        base = endpoints[provider];
    }
    const slot = JSON.stringify([getCurrentUserHandle(), provider, provider === 'custom' ? kind : '', base]);
    const key = credentials.lookup(slot);
    const native = kind === 'vision' && !key && Object.hasOwn(nativeVision, provider) && !!secret_state[nativeVision[provider]];
    return { base, slot, key, native, provider };
}
export function connectionState(routes) {
    const states = {};
    for (const kind of ['image', 'vision']) {
        try {
            const { key, native } = destination(kind, routes[kind]);
            const optional = kind === 'image' && isLocal(routes[kind].provider);
            const configured = optional ? routes[kind].model != null : !!key || native;
            states[kind] = { configured, saved: !!key, native, optional };
        } catch {
            states[kind] = { invalid: true };
        }
    }
    return { states, image: states.image.configured, vision: states.vision.configured };
}
export function hasImageKey(route) {
    return !!destination('image', route).key || isLocal(route.provider);
}
function deadline(signal, ms) {
    const c = new AbortController(),
        stop = () => c.abort();
    if (signal?.aborted) stop();
    else signal?.addEventListener('abort', stop, { once: true });
    const timer = setTimeout(stop, ms);
    return {
        signal: c.signal,
        clear() {
            clearTimeout(timer);
            signal?.removeEventListener('abort', stop);
        },
    };
}
// Never reuse getRequestHeaders() for external calls. Never replay a failed POST.
async function request(conn, path, content, signal, binary = false, rejected) {
    const headers = {};
    if (conn.key) {
        const basic = conn.provider === 'webui' && conn.key.includes(':');
        headers.Authorization = basic ? 'Basic ' + btoa(conn.key) : 'Bearer ' + conn.key;
    }
    let body = content;
    if (content && !(content instanceof FormData)) {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify(content);
    }
    const r = await fetch(conn.base + path, {
        method: body ? 'POST' : 'GET',
        body,
        headers,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        cache: 'no-store',
        signal,
    });
    if (!r.ok) {
        if (rejected) throw rejected(await errorPayload(r), r.status);
        const e = Error('HTTP ' + r.status);
        e.code = r.status;
        throw e;
    }
    return binary ? r.blob() : r.json();
}
export async function probeLocal(route, list, signal) {
    if (!isLocal(route.provider)) throw Error(tr('请选择有效服务商。'));
    const conn = destination('image', route);
    const timer = deadline(signal, 15000);
    try {
        await credentials.verify(conn.slot, conn.key, true);
        if (timer.signal.aborted) throw new DOMException('Cancelled', 'AbortError');
        if (destination('image', route).key !== conn.key) throw new LocalError(tr('服务器密钥已变化，请刷新页面再操作。'));
        return await discoverLocal(route.provider, list, path => request(conn, path, undefined, timer.signal));
    } catch (e) {
        if (e instanceof LocalError || e.message === tr('无法确认服务器密钥，未提交。请检查连接并刷新页面。')) throw e;
        throw new LocalError(tr('连接失败：{0}。请检查地址、鉴权、CORS 和浏览器的本地网络权限。', failure(e)));
    } finally { timer.clear(); }
}
function failure(e) {
    return (
        { 400: tr('请求参数被拒绝'), 401: tr('密钥无效'), 402: tr('余额不足'), 403: tr('没有访问权限'),
            413: tr('参考图数据过大，请减少图片或缩小尺寸'), 422: tr('请求参数被拒绝'), 429: tr('超过频率或额度限制'),
            500: tr('接口内部错误'), 502: tr('上游网关异常'), 503: tr('服务暂不可用'), 504: tr('网关等待超时') }[e.code] ||
        (e.name === 'AbortError' ? tr('超时或中断') : e.code ? 'HTTP ' + e.code : tr('网络、跨域限制或响应格式异常'))
    );
}
export async function recognize(route, image, prompt, signal, comparison = null) {
    if (!credentials.status().loaded || credentials.status().busy) throw Error(tr('密钥尚未读取完成，请检查模型设置后重试。'));
    const conn = destination('vision', route);
    if (!conn.key && !conn.native) throw Error(tr('请先在模型设置中配置识图密钥。'));
    if (conn.key) await credentials.verify(conn.slot, conn.key);
    const messages = [
        {
            role: 'user',
            content: [
                { type: 'image_url', image_url: { url: image } },
                { type: 'text', text: prompt },
            ],
        },
    ];
    if (comparison) {
        if (signal?.aborted || !comparison.live()) throw Error(tr('图片或提示词已变化，请重新打开核对。'));
        messages.unshift({ role: 'system', content: comparison.instructions });
    }
    const maxTokens = comparison ? 2048 : 1024;
    const { model, provider } = route;
    const timer = deadline(signal, 60000);
    try {
        let result;
        if (conn.native) {
            const res = await host(
                '/api/backends/chat-completions/generate',
                { chat_completion_source: provider, model, messages, stream: false, include_reasoning: false, max_tokens: maxTokens },
                timer.signal,
            );
            result = await res.json();
        } else {
            result = await request(
                conn,
                '/chat/completions',
                {
                    model,
                    messages,
                    stream: false,
                    ...(provider === 'openai' ? { max_completion_tokens: maxTokens } : { max_tokens: maxTokens }),
                    ...(provider === 'deepseek' ? { thinking: { type: 'disabled' } } : {}),
                },
                timer.signal,
            );
        }
        const caption = result?.choices?.[0]?.message?.content;
        if (typeof caption !== 'string' || !caption.trim()) throw Error();
        if (comparison && result.choices[0].finish_reason === 'length') return caption.trim() + '\n' + tr('识图回复已截断，核对结果可能不完整。');
        return caption.trim();
    } catch (e) {
        throw Error((conn.native ? tr('酒馆识图接口未返回有效描述') : tr('浏览器识图失败')) + tr('：') + failure(e));
    } finally {
        timer.clear();
    }
}
function secureLink(value) {
    const u = new URL(value);
    if (
        u.protocol !== 'https:' ||
        u.username ||
        u.password ||
        u.port ||
        !u.hostname.includes('.') ||
        /^[\d.]+$/.test(u.hostname) ||
        /\.(?:local|localhost)$/.test(u.hostname)
    )
        throw Error();
    return u.href;
}
async function upload(send, data) {
    const form = new FormData();
    form.set('file', asBlob(data), 'reference.jpg');
    const result = await send('/uploads/images?retention_days=3', form);
    if (result?.retention_days !== 3) throw Error();
    return secureLink(result.url);
}
function pause(signal) {
    return new Promise((resolve, reject) => {
        const abort = () => {
            clearTimeout(timer);
            reject(new DOMException('Cancelled', 'AbortError'));
        };
        const timer = setTimeout(() => {
            signal.removeEventListener('abort', abort);
            resolve();
        }, 3000);
        if (signal.aborted) abort();
        else signal.addEventListener('abort', abort, { once: true });
    });
}
async function output(blob) {
    if (!blob.size || blob.size > 16 * 1024 * 1024) throw Error();
    const bytes = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
    const head = String.fromCharCode(...bytes);
    let format;
    if (bytes[0] === 255 && bytes[1] === 216) format = 'jpg';
    else if (head.startsWith('\x89PNG\r\n\x1a\n')) format = 'png';
    else if (/^RIFF[\s\S]{4}WEBPVP8[ LX]/.test(head)) format = 'webp';
    if (!format) throw Error();
    return { format, data: (await getBase64Async(blob)).split(',')[1] };
}
export class StudioError extends Error {}
let busy = false;
export async function generate(job, valid, signal, progress = () => {}) {
    if (busy) throw new StudioError(tr('当前页面已有绘图任务，未重复提交。'));
    const { provider, model, options, prompt, publicUploadCount } = job;
    const conn = destination('image', job);
    const local = isLocal(provider);
    if (!conn.key && !local) throw new StudioError(tr('请先在「模型与默认参数」中保存生图密钥。'));
    if (!prompt.trim() || prompt.length > 32000) throw new StudioError(tr('请检查提示词长度。'));
    const timer = deadline(signal, 14 * 60000);
    signal = timer.signal;
    let phase = tr('准备参考图'),
        id,
        link,
        uploaded = false;
    const rejected = (payload,status) => new ProviderFailure(payload,status,conn.key,prompt);
    const send = async (path,body,binary=false) => {
        const result = await request(conn,path,body,signal,binary,rejected);
        if (!binary && result?.error && !path.startsWith('/tasks/')) throw rejected(result);
        return result;
    };
    const setPhase = (value, label=value, task) => {
        phase = value;
        if (task) id = taskLabel(task,conn.key,prompt);
        progress(label);
    };
    const syncRequest = () => setPhase(tr('提交绘图'),tr('发送绘图请求 · 等待响应'));
    const check = () => {
        if (signal.aborted || !valid() || destination('image', job).key !== conn.key) throw Error(tr('聊天或连接已变化'));
    };
    busy = true;
    try {
        progress(job.images?.length || job.cover || job.reference ? tr('处理参考图') : tr('准备绘图'));
        const data = await references(job, signal);
        check();
        const params = local ? localParams(job, data) : null;
        progress(tr('核对绘图配置'));
        await credentials.verify(conn.slot, conn.key, local);
        check();
        if (provider === 'comfy') {
            const blob = await runComfy(job, data, params, {
                send, rejected, asBlob, check, wait: () => pause(signal), phase: setPhase,
            });
            setPhase(tr('读取成图'));
            return await output(blob);
        }
        if (provider === 'webui') {
            if (data.length > 1) {
                progress(tr('核对 ControlNet 单元'));
                const probe = deadline(signal, 15000);
                try {
                    await checkUnits(job, data.length - 1, path => request(conn, path, undefined, probe.signal));
                } catch {
                    throw new LocalError(tr('无法核实 ControlNet 的单元数、模型或预处理器，请重新读取。未发送图片。'));
                } finally { probe.clear(); }
                check();
            }
            const body = webuiPayload(job, data, params);
            syncRequest();
            const response = await send(data.length ? '/sdapi/v1/img2img' : '/sdapi/v1/txt2img', body);
            if (typeof response?.images?.[0] !== 'string') throw rejected(response);
            setPhase(tr('读取成图'));
            const src = response.images[0];
            return await output(asBlob(src.startsWith('data:') ? src : 'data:image/png;base64,' + src));
        }
        if (provider === 'openrouter') {
            const body = routerPayload(model, prompt, options, data);
            syncRequest();
            const response = await send('/images', body);
            setPhase(tr('读取成图'));
            const b64 = response?.data?.[0]?.b64_json;
            if (typeof b64 !== 'string' || !b64) throw rejected(response);
            return await output(asBlob('data:image/png;base64,' + b64));
        }
        const payload = { model, prompt, n: 1 };
        if (provider === 'apimart') {
            Object.assign(payload, marketOptions(model, options));
            const publish = requiresPublicRefs(job);
            if (
                (publish && data.length ? data.length : undefined) !== publicUploadCount ||
                data.length > maxReferences(job)
            )
                throw Error(tr('参考图数量不符或尚未确认上传。'));
            if (publish && data.length) {
                uploaded = true;
                payload.image_urls = [];
                for (const [i,image] of data.entries()) {
                    check();
                    setPhase(tr('上传参考图'),tr('上传参考图 {0}/{1}',i+1,data.length));
                    payload.image_urls.push(await upload(send, image));
                }
            } else if (data.length) payload.image_urls = data;
            check();
            setPhase(tr('提交绘图'));
            const created = await send('/images/generations',payload);
            const taskId = created?.data?.[0]?.task_id;
            if (typeof taskId !== 'string' || !/^[-\w]{1,160}$/.test(taskId) || created.data[0].error) throw rejected(created);
            setPhase(tr('查询进度'), tr('已提交 · 等待生成'), taskId);
            for (;;) {
                await pause(signal);
                const response = await send('/tasks/' + taskId + '?language=' + (english ? 'en' : 'zh'));
                const task = response?.data;
                if (['failed', 'cancelled', 'canceled'].includes(task?.status)) {
                    phase = task.status === 'failed' ? tr('服务商生成') : tr('任务已取消');
                    throw rejected(response);
                }
                if (response?.error || task?.error) throw rejected(response);
                if (['pending','processing'].includes(task?.status)) {
                    progress(task.status === 'pending' ? tr('已提交 · 排队中') : tr('已提交 · 生成中'));
                    continue;
                }
                if (task?.status !== 'completed') throw rejected(response);
                setPhase(tr('下载成图'));
                link = secureLink(task.result.images[0].url[0]);
                // No authentication, cookies, chat info or referrer on a signed CDN URL.
                const res = await fetch(link, { credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal });
                if (!res.ok) throw rejected(null,res.status);
                const blob = await res.blob();
                setPhase(tr('读取成图'));
                return await output(blob);
            }
        }
        if (provider === 'localai') payload.response_format = 'b64_json';
        else if (!['openai', 'custom'].includes(provider) || !['auto', '1024x1024', '1024x1536', '1536x1024'].includes(options.size))
            throw Error();
        payload.size = options.size;
        let body = payload;
        if (data.length) {
            body = new FormData();
            for (const [k, v] of Object.entries(payload)) body.set(k, String(v));
            data.forEach((s, i) => body.append(data.length === 1 ? 'image' : 'image[]', asBlob(s), `ref${i + 1}.jpg`));
        }
        check();
        syncRequest();
        const response = await send(data.length ? '/images/edits' : '/images/generations',body);
        const b64 = response?.data?.[0]?.b64_json;
        if (typeof b64 !== 'string' || !b64) throw rejected(response);
        setPhase(tr('读取成图'));
        return await output(asBlob('data:image/png;base64,' + b64));
    } catch (e) {
        if (e instanceof LocalError) throw new StudioError(e.message);
        if (phase === tr('准备参考图') && e.message === tr('无法确认服务器密钥，未提交。请检查连接并刷新页面。')) throw new StudioError(e.message);
        if (phase === tr('准备参考图'))
            throw new StudioError(
                tr('未提交生图。') + (/^(参考图|聊天或连接|请核对|请通过)/.test(e.message) ? e.message : tr('请检查参考图、尺寸与网络。')),
            );
        const remote = e instanceof ProviderFailure;
        const reason = provider === 'openrouter' && phase === tr('读取成图') && !e.hasReason
            ? tr('未收到有效的内嵌图片，请检查 OpenRouter 活动记录')
            : remote && !e.code ? (e.hasReason ? tr('请查看接口返回的原因') : tr('接口未提供可显示的错误原因')) : failure(e);
        const message = phase === tr('任务已取消') ? tr('任务已取消，未自动重试。') : local
            ? tr('本地接口 · {0}失败：{1}。未自动重试，请先检查服务端记录。', phase, reason)
            : tr('{0}失败{1}。{2}{3}未自动重试，请先查服务商记录。', phase, tr('：') + reason, '', uploaded ? tr('参考图可能已上传并保留 3 天。') : '');
        const error = new StudioError(message);
        error.details = remote ? e.details : '';
        error.taskId = id;
        if (link) error.link = link;
        throw error;
    } finally {
        timer.clear();
        busy = false;
    }
}