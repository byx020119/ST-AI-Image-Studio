import { tr } from './i18n.js';
import { prepareWorkflow, workflowInputs, workflowKey } from './comfy-workflow.js';
import { controlArgs, controlCatalog, unitCount } from './controlnet.js';

export const localDefaults = Object.freeze({
    comfy: 'http://127.0.0.1:8188',
    webui: 'http://127.0.0.1:7860',
    localai: 'http://127.0.0.1:8080/v1',
});
export const isLocal = (provider) => Object.hasOwn(localDefaults, provider);
export class LocalError extends Error {}

export function multiCounts(workflows) {
    return Array.from({ length: 9 }, (_, i) => i + 2).filter((n) => workflows?.[n]);
}
export function localLimit(route) {
    if (route.provider === 'comfy') return Math.max(1, ...multiCounts(route.workflows));
    if (route.provider === 'webui') return 1 + unitCount(route);
    return 10;
}
// Figure numbers stay in the user's selection order, even when the original
// being edited is explicitly appended last and must feed the base slot.
function orderedIndices(count, primary) {
    const order = Array.from({ length: count }, (_, i) => i);
    if (primary) order.unshift(...order.splice(primary, 1));
    return order;
}
export function localNotice(target, count, primary, action) {
    const { provider, baseUrl, workflows, controlNet } = target.request;
    const type = count ? tr('图生图') : tr('文生图');
    const destination = tr('确认后提交至 {0}。', baseUrl);
    const text = action === 'repeat' ? tr('不调用文字 AI。') : tr('AI 构思或优化仍使用聊天模型，可能计费。');
    const parts = [type];
    const order = orderedIndices(count, primary);
    const role = (index, name) => tr('图{0} → {1}', index + 1, name);
    if (provider === 'comfy') {
        let flow;
        try {
            flow = workflowInputs(workflows, count);
        } catch {
            return { error: tr('没有匹配 {0} 张图的工作流。请调整数量或导入对应工作流。', count) };
        }
        if (action && count && !flow.load) return { error: tr('修改或带图重绘需要连接 VAEEncode 的底图节点。') };
        parts.push(workflows?.[workflowKey(count)] ? tr('已导入') : tr('内置'));
        flow.loads.forEach((id, i) => {
            const labels = [...flow.roles.get(id)].map((v) => (v === 'base' ? tr('底图') : v));
            parts.push(role(order[i], `${labels.join('+')} #${id}`));
        });
    } else if (provider === 'webui' && count) {
        parts.push(role(order[0], tr('底图')));
        order.slice(1).forEach((index, i) => {
            const unit = controlNet?.[i];
            parts.push(role(index, `ControlNet ${i + 1} (${unit?.module} · ${unit?.model} × ${unit?.weight})`));
        });
    } else if (count > 1) parts.push(tr('按图号提交 {0} 张，接口需支持多图。', count));
    return { notice: [...parts, destination + text].join(' · ') };
}

// These exceptions apply ONLY to explicitly selected browser-direct image
// adapters. Do not loosen custom cloud/vision, CDN or SillyTavern URL checks.
export function localBase(provider, value) {
    const invalid = () => {
        throw new LocalError(tr('请填写本机或内网 IP 的 HTTP 地址，或可信 HTTPS 地址。勿包含密钥、查询或片段。'));
    };
    if (!isLocal(provider) || typeof value !== 'string' || value.length > 300) invalid();
    const match = /^(https?):\/\/(\[::1\]|[a-z\d.-]+)(?::([1-9]\d{0,4}))?((?:\/[\w.~-]+)*\/?)$/i.exec(value);
    if (!match || match[4].split('/').some((v) => v === '.' || v === '..')) invalid();
    let url;
    try {
        url = new URL(value);
    } catch {
        invalid();
    }
    const host = url.hostname;
    if (host !== match[2].toLowerCase() || host === '0.0.0.0' || host.endsWith('.') || host.includes('..')) invalid();
    const [a, b] = host.split('.').map(Number);
    const privateIp =
        /^\d+\.\d+\.\d+\.\d+$/.test(host) &&
        (a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 100 && b >= 64 && b <= 127));
    if (url.protocol === 'http:' && host !== 'localhost' && host !== '[::1]' && !privateIp) invalid();
    const prefix = url.pathname.replace(/\/$/, '');
    return url.origin + (prefix || (provider === 'localai' ? '/v1' : ''));
}

export function validLocalModel(name) {
    return (
        typeof name === 'string' &&
        name.length > 0 &&
        name.length <= 240 &&
        name.trim() === name &&
        !/[\x00-\x1f\x7f<>?"|*]/.test(name) &&
        !name.includes('://') &&
        !/^[a-z]:[\\/]/i.test(name) &&
        !name.split(/[\\/]/).some((part) => !part || ['.', '..', '__proto__', 'constructor', 'prototype'].includes(part))
    );
}
export function validateLocal(route) {
    localBase(route.provider, route.baseUrl);
    if (!(route.provider === 'webui' && route.model === '') && !validLocalModel(route.model))
        throw new LocalError(tr('请在「模型与默认参数」中刷新并选择模型，或手动填写模型名称。'));
}
export function localFields(provider) {
    const size = [
        tr('尺寸'),
        '768x1024',
        '1024x768',
        '1024x1024',
        '832x1216',
        '1216x832',
        '512x768',
        '768x512',
        '512x512',
        '1024x1536',
        '1536x1024',
        '768x1344',
        '1344x768',
    ];
    if (provider === 'localai') return { size };
    return {
        size,
        steps: [tr('步数'), '24', '4', '8', '12', '16', '20', '28', '30', '32', '40', '50'],
        cfg: ['CFG', '6', '1', '2', '3', '4', '5', '7', '7.5', '8', '9', '10', '12'],
        denoise: [tr('重绘幅度'), '0.55', '0.2', '0.3', '0.4', '0.5', '0.6', '0.7', '0.8', '0.9'],
    };
}
export function localParams(job, images) {
    validateLocal(job);
    if (
        !Array.isArray(images) ||
        images.length > localLimit(job) ||
        (job.primary !== undefined && (!Number.isInteger(job.primary) || job.primary < 0 || job.primary >= images.length)) ||
        images.some((v) => typeof v !== 'string' || !v.startsWith('data:image/jpeg;base64,'))
    )
        throw new LocalError(tr('请核对参考图数量、底图编号与格式。'));
    const fields = localFields(job.provider);
    for (const [key, [, ...allowed]] of Object.entries(fields)) {
        if (!allowed.includes(job.options?.[key])) throw new LocalError(tr('请核对本地生成参数。'));
    }
    const { size, steps, cfg, denoise } = job.options;
    const [width, height] = size.split('x').map(Number);
    return { width, height, steps: Number(steps), cfg: Number(cfg), denoise: Number(denoise) };
}

// User-triggered GETs only; no background discovery or model switching.
export async function discoverLocal(provider, list, get) {
    let models;
    if (provider === 'webui' && list === 'controlnet') return controlCatalog(get);
    if (provider === 'comfy') {
        if (!list) {
            const info = await get('/system_stats');
            if (!info?.system && !Array.isArray(info?.devices)) throw Error();
            return;
        }
        const loader = (await get('/object_info/CheckpointLoaderSimple'))?.CheckpointLoaderSimple;
        models = loader?.input?.required?.ckpt_name?.[0];
    } else if (provider === 'webui') {
        if (!list) {
            const info = await get('/sdapi/v1/options');
            if (!info || !Object.hasOwn(info, 'sd_model_checkpoint')) throw Error();
            return;
        }
        models = (await get('/sdapi/v1/sd-models'))?.map((m) => m?.title || m?.model_name);
    } else if (provider === 'localai') {
        models = (await get('/models'))?.data?.map((m) => m?.id);
    }
    if (!Array.isArray(models)) throw Error();
    return [...new Set(models.filter(validLocalModel))].slice(0, 2000);
}

export function webuiPayload(job, images, params) {
    const { width, height, steps, cfg, denoise } = params;
    const body = {
        prompt: job.prompt,
        width,
        height,
        steps,
        cfg_scale: cfg,
        seed: -1,
        n_iter: 1,
        batch_size: 1,
        send_images: true,
        save_images: false,
        do_not_save_samples: true,
        do_not_save_grid: true,
    };
    if (job.model) {
        body.override_settings = { sd_model_checkpoint: job.model };
        body.override_settings_restore_afterwards = true;
    }
    if (images.length) {
        const [base, ...extra] = orderedIndices(images.length, job.primary).map((i) => images[i]);
        Object.assign(body, { init_images: [base], denoising_strength: denoise, resize_mode: 1, include_init_images: false });
        if (extra.length) body.alwayson_scripts = { controlnet: { args: controlArgs(job.controlNet, extra) } };
    }
    return body;
}

function safeFile(name) {
    return typeof name === 'string' && /^[^/\\:\x00-\x1f]{1,240}\.(?:png|webp|jpe?g)$/i.test(name) && !name.startsWith('.');
}
export async function runComfy(job, images, params, { send, check, wait, phase, asBlob, rejected }) {
    let flow;
    try {
        flow = prepareWorkflow(job, params, images.length);
    } catch {
        throw new LocalError(tr('工作流无效或与参考图不匹配。请重新导入或恢复内置工作流。'));
    }
    if (images.length && job.requireBase && !flow.load) throw new LocalError(tr('修改或带图重绘需要连接 VAEEncode 的底图节点。'));
    const order = orderedIndices(images.length, job.primary);
    for (const [i, load] of flow.loads.entries()) {
        const form = new FormData();
        const filename = 'ais-' + Array.from(crypto.getRandomValues(new Uint32Array(4)), (x) => x.toString(16)).join('') + '.jpg';
        form.set('image', asBlob(images[order[i]]), filename);
        form.set('type', 'input');
        form.set('overwrite', 'false');
        check();
        phase(tr('上传参考图'), tr('上传参考图 {0}/{1}', i+1, flow.loads.length));
        const ref = await send('/upload/image', form);
        if (ref?.type !== 'input' || ref.subfolder || ref.name !== filename) throw Error();
        flow.graph[load].inputs.image = ref.name;
    }
    check();
    phase(tr('提交绘图'));
    const created = await send('/prompt', { prompt: flow.graph });
    const id = created?.prompt_id;
    if (typeof id !== 'string' || !/^[-\w]{1,128}$/.test(id) || created.error || Object.keys(created.node_errors || {}).length)
        throw rejected(created);
    phase(tr('查询进度'), tr('已提交 · 等待生成'), id);
    for (;;) {
        await wait();
        const history = await send('/history/' + id);
        if (!history || typeof history !== 'object' || Array.isArray(history)) throw Error();
        if (!Object.hasOwn(history, id)) continue;
        const entry = history[id];
        const messages = Array.isArray(entry?.status?.messages) ? entry.status.messages : [];
        const problem = messages.find(msg => ['execution_error', 'execution_interrupted'].includes(msg?.[0]));
        if (entry?.status?.status_str === 'error' || problem) {
            phase(problem?.[0] === 'execution_interrupted' ? tr('任务已取消') : tr('服务商生成'));
            const info = problem?.[1];
            throw rejected({ error: { code:info?.exception_type || problem?.[0], message:info?.exception_message } });
        }
        const image = entry?.outputs?.[flow.out]?.images?.[0];
        if (!image && entry?.status?.completed === false) continue;
        if (!safeFile(image?.filename) || image.subfolder || !['temp', 'output'].includes(image.type)) throw Error();
        phase(tr('下载成图'));
        const query = new URLSearchParams({ filename: image.filename, subfolder: '', type: image.type });
        return send('/view?' + query, undefined, true);
    }
}
