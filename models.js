import { hasAdvancedOutput, maxReferences, outputFields, requiresPublicRefs } from './provider-options.js';
import { tr } from './i18n.js';
import { config, context, warn } from './ui.js';
import { routerImages } from './openrouter-images.js';
import { localControls } from './local-settings.js';
import { isLocal, localDefaults, validateLocal, validLocalModel } from './local-images.js';
import { changeCredential, credentialStatus, loadCredentials } from './browser-service.js';

const names = {
    apimart: 'APIMart', deepseek: 'DeepSeek', openai: 'OpenAI', openrouter: 'OpenRouter', custom: tr('自定义 · OpenAI 兼容'),
    comfy: tr('本地 · ComfyUI'), webui: tr('本地 · SD WebUI / Forge'), localai: tr('本地 · OpenAI 兼容'),
};
const images = { 'gpt-image-2': 'GPT Image 2' };
const vision = { 'gpt-4.1-mini': 'GPT-4.1 mini', 'gpt-5.4-mini': 'GPT-5.4 mini' };
const catalog = {
    image: {
        apimart: {
            'seedream-5-5': 'Seedream 5.5',
            'seedream-5-0-flash': 'Seedream 5.0 Flash',
            ...images,
            'gpt-image-2.6-sunburst': 'GPT Image 2.6 Sunburst',
            'gpt-image-2.6-flare': 'GPT Image 2.6 Flare',
            'gemini-3.1-flash-image-preview': 'Nano Banana 2',
            'gemini-nano-banana-3': 'Gemini Nano Banana 3',
            'kling-v4-image': 'Kling V4 Image',
            'minimax-h3-image': 'MiniMax H3 Image',
            'grok-imagine-2.0-ext': 'Grok Imagine 2.0 Ext',
        },
        openrouter: routerImages,
        openai: images,
        custom: images,
        comfy: {}, webui: {}, localai: {},
    },
    vision: {
        deepseek: { 'deepseek-flash': 'DeepSeek Flash' },
        openai: vision,
        apimart: vision,
        openrouter: { 'openai/gpt-4.1-mini': 'GPT-4.1 mini', 'openai/gpt-5.4-mini': 'GPT-5.4 mini' },
        custom: vision,
    },
};
const kinds = ['image', 'vision'];
const fixedImageList = (kind, provider) => kind === 'image' && ['apimart', 'openrouter'].includes(provider);
const qualities = { low: tr('低画质'), medium: tr('中画质'), high: tr('高画质'), xhigh: tr('超高画质'), max: tr('最高画质') };
const displayValue = (key, value) => value === 'auto' ? tr('自动') : key === 'quality' ? qualities[value] : value;
const title = { image: tr('生图模型'), vision: tr('多模态模型（识图）') };
function selection(kind) {
    const s = config();
    const group = (s[kind + 'Settings'] ??= {});
    const provider = (group.provider ??= Object.keys(catalog[kind])[0]);
    if (!Object.hasOwn(catalog[kind], provider)) throw Error(tr('不支持当前服务商，请核对模型设置。'));
    const list = catalog[kind][provider];
    const item = ((group.choices ??= {})[provider] ??= isLocal(provider)
        ? { baseUrl: localDefaults[provider], model: provider === 'webui' ? '' : 'manual' }
        : { model: Object.keys(list)[0] });
    return { group, provider, list, item };
}
function routeFor(kind) {
    const { provider, item } = selection(kind);
    return {
        provider,
        model: item.model === 'manual' ? item.id || (isLocal(provider) ? null : '') : item.model,
        ...(provider === 'custom' || isLocal(provider) ? { baseUrl: item.baseUrl || '' } : {}),
    };
}
export const routes = () => ({ image: routeFor('image'), vision: routeFor('vision') });
function validBase(value) {
    try {
        const u = new URL(value);
        return (
            /^https:\/\/[a-z0-9.-]+(?:\/[\w.~-]+)*\/?$/i.test(value) &&
            value.length <= 300 &&
            u.hostname.includes('.') &&
            !/^[\d.]+$/.test(u.hostname) &&
            !/\.(?:local|localhost)?$/.test(u.hostname) &&
            !value.split('/').some((x) => x === '.' || x === '..')
        );
    } catch {
        return false;
    }
}
function label(kind) {
    const { provider, model, baseUrl } = routeFor(kind);
    const list = catalog[kind][provider];
    const name = Object.hasOwn(list, model) ? list[model] : model || (provider === 'webui' && model === '' ? tr('使用 WebUI 当前模型') : tr('未填写模型'));
    return `${provider === 'custom' ? baseUrl || tr('自定义') : names[provider]} · ${name}`;
}
// Capture a complete routing decision before rendering the first paid confirmation.
export function modelTarget(kind) {
    const request = routeFor(kind);
    if (request.provider === 'custom' && !validBase(request.baseUrl)) throw Error(tr('请先填写{0}的 HTTPS 接口地址。', title[kind]));
    const local = isLocal(request.provider);
    if (local) {
        validateLocal(request);
        if (request.provider === 'comfy') request.workflows = structuredClone(selection(kind).item.workflows ?? {});
        if (request.provider === 'webui') request.controlNet = structuredClone(selection(kind).item.controlNet ?? []);
    } else if (!/^[-\w.][\w./:@+-]{0,159}$/.test(request.model)) throw Error(tr('请先填写有效的{0} ID。', title[kind]));
    const market = kind === 'image' && request.provider === 'apimart';
    if (fixedImageList(kind, request.provider) && !Object.hasOwn(catalog.image[request.provider], request.model)) {
        throw Error(tr('生图服务商不支持此模型，请重新选择。'));
    }
    return {
        local,
        publicRefs: market && requiresPublicRefs(request),
        maxRefs: kind === 'image' ? maxReferences(request) : 10,
        costNote: market && request.model.startsWith('gpt-image-2.6-') ? tr('自动质量按最高档预扣，按实际档位结算。') : '',
        request: Object.freeze(request),
        label: label(kind),
        advancedOutput: hasAdvancedOutput(request),
    };
}
function renderOutput(root, route, previous, change) {
    const { item } = selection('image');
    const options = {}, saved = isLocal(route.provider) ? item.defaults : item.outputs?.[route.model];
    root.replaceChildren();
    for (const [key, [label, ...values]] of Object.entries(outputFields(route))) {
        const control = document.createElement('select'),
            row = document.createElement('label');
        row.textContent = label;
        for (const value of values) control.add(new Option(displayValue(key, value), value));
        options[key] = control.value = [previous?.[key], saved?.[key], values[0]].find((v) => values.includes(v));
        control.dataset.output = key;
        control.onchange = () => {
            options[key] = control.value;
            change(options);
        };
        row.append(control);
        root.append(row);
    }
    return options;
}
export function modelOutput(el, draft, change) {
    const row = document.createElement('div');
    row.className = 'sr-direction-row';
    el('output').append(row);
    el('advanced').hidden = true;
    const route = draft.target.request;
    const old = draft.previousModel;
    const previous = old?.provider === route.provider && old?.model === route.model ? draft.previousOptions : null;
    const sync = (options) => {
        el('spec').textContent = isLocal(route.provider) ? options.size : Object.entries(options)
            .map(([key, value]) => displayValue(key, value))
            .join(' · ');
    };
    const options = renderOutput(row, route, previous, (values) => {
        sync(values);
        change();
    });
    sync(options);
    return {
        options,
        valid: true,
        get framing() {
            return el('spec').textContent;
        },
        busy(value) {
            el('notes').disabled = value;
            for (const input of row.querySelectorAll('select')) input.disabled = value;
        },
    };
}
export function modelSettings(panel, refresh) {
    const root = panel.querySelector('#ais-providers'),
        extra = panel.querySelector('#ais-other-output');
    const fields = {};
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.dataset.key = 'retry';
    retry.textContent = tr('密钥读取失败，点击重试');
    retry.hidden = true;
    root.before(retry);
    async function start() {
        const loading = loadCredentials();
        refresh(false);
        try {
            await loading;
        } catch {
            /* Show the retry control without interrupting chat. */
        }
        refresh(false);
    }
    retry.onclick = (e) => {
        if (e.isTrusted) void start();
    };
    const save = () => context().saveSettingsDebounced();
    function output() {
        const route = routeFor('image');
        extra.hidden = hasAdvancedOutput(route);
        panel.querySelector('#ais-advanced-output').hidden = !extra.hidden;
        if (!extra.hidden)
            renderOutput(extra, route, null, (values) => {
                const { item } = selection('image');
                if (isLocal(route.provider)) item.defaults = { ...values };
                else if (route.model && route.model !== '__proto__') (item.outputs ??= {})[route.model] = { ...values };
                save();
            });
    }
    for (const kind of kinds) {
        const block = document.createElement('section');
        block.className = 'ais-provider';
        block.dataset.kind = kind;
        block.innerHTML = `<label>Provider · ${kind === 'image' ? tr('生图') : tr('识图')}<select id="ais-${kind}-provider"></select></label>
        <label hidden>${tr('接口根地址（含版本路径）')}<input type="url" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" maxlength="300" placeholder="https://example.com/v1"></label>
        <label>${title[kind]}<select id="ais-${kind}-model"></select></label>
        <label hidden>${tr('模型 ID')}<input type="text" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="160" placeholder="${tr('填写接口要求的完整模型 ID')}"></label>
        <small class="ais-protocol"></small>
        <details><summary></summary><small class="ais-key-help"></small>
        <div class="ais-row"><input type="password" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="${title[kind]} ${tr('API 密钥')}" placeholder="${tr('输入 API 密钥')}" maxlength="1024"></div>
        <div class="ais-row"><button type="button" data-key="save" class="ais-primary">${tr('保存密钥')}</button><button type="button" class="ais-danger" data-key="delete">${tr('删除密钥')}</button></div></details>`;
        root.append(block);
        const [provider, model] = block.querySelectorAll('select'),
            [base, id, key] = block.querySelectorAll('input');
        const summary = block.querySelector('summary'),
            remove = block.querySelector('[data-key=delete]');
        fields[kind] = { summary, remove, key, store: block.querySelector('[data-key=save]') };
        for (const name of Object.keys(catalog[kind])) provider.add(new Option(names[name], name));
        const local = kind === 'image' && localControls({ panel, base, model, id, key, selected: () => selection(kind), update: () => update() });
        const build = () => {
            const { provider: name, list, item } = selection(kind);
            key.value = '';
            provider.value = name;
            model.replaceChildren();
            for (const [value, text] of Object.entries(list)) model.add(new Option(text, value));
            if (name !== 'deepseek' && !fixedImageList(kind, name)) model.add(new Option(tr('手动填写模型 ID'), 'manual'));
            model.value = item.model;
            id.value = item.id || '';
            base.value = item.baseUrl || '';
            id.parentElement.hidden = item.model !== 'manual';
            base.parentElement.hidden = name !== 'custom';
            if (local) local.build();
            block.querySelector('details').open = false;
            summary.textContent = tr('API 密钥 · 检查配置中');
            remove.hidden = true;
            block.querySelector('.ais-protocol').textContent =
                name === 'custom'
                    ? (kind === 'image'
                          ? tr('需支持 Images API（b64_json）；带参考图时需支持 /images/edits。')
                          : tr('需支持 Chat Completions 图片输入。')) + tr(' 仅使用可信公网 HTTPS 接口，地址中勿填密钥。')
                    : name === 'deepseek'
                      ? tr('DeepSeek 目前仅 Flash 支持识图。')
                      : name === 'apimart' && kind === 'image'
                        ? tr('按所选模型的分辨率与参考图计费。')
                        : tr('模型须在你的账户中可用。');
            if (fixedImageList(kind, name)) showImageNote();
            if (isLocal(name)) {
                const help = {
                    comfy: tr('内置标准检查点工作流。可导入 API JSON。参考图将存入 ComfyUI 的 input 目录。'),
                    webui: tr('请启用 WebUI API。可沿用当前模型或临时指定检查点。'),
                    localai: tr('需支持 Images API（b64_json）；带参考图时需支持 /images/edits。'),
                };
                block.querySelector('.ais-protocol').textContent = help[name] + tr('浏览器直连，127.0.0.1 指当前设备。') +
                    (name === 'localai' ? tr('最多 10 张，实际取决于接口。') : '');
            }
            let note = tr('同服务商的直连请求共用密钥。');
            if (isLocal(name)) note = name === 'webui' ? tr('可选：Bearer 密钥或用户名:密码（Basic）。') : tr('可选：仅用于此地址的 Bearer 密钥。');
            else if (kind === 'vision' && ['deepseek', 'openai', 'openrouter'].includes(name)) note = tr('未单独保存时使用酒馆对应的官方密钥。');
            else if (name === 'custom') note = tr('仅此用途和地址使用。');
            block.querySelector('.ais-key-help').textContent = note + tr('明文保存在酒馆账户中，请勿分享账户备份。');
        };
        function showImageNote() {
            const target = modelTarget('image');
            if (target.request.provider === 'openrouter') {
                block.querySelector('.ais-protocol').textContent = tr('需保存 OpenRouter 扩展密钥。最多 {0} 张参考图，随请求发送，不创建公开链接。', target.maxRefs);
                return;
            }
            block.querySelector('.ais-protocol').textContent = target.publicRefs
                ? tr('最多 {0} 张参考图。带图生成需确认上传至 APIMart 公开链接（3 天），可能另计费。', target.maxRefs)
                : target.costNote || tr('按所选模型的分辨率与参考图计费。');
        }
        const update = () => {
            save();
            if (kind === 'image') output();
            void refresh(false);
        };
        provider.onchange = () => {
            selection(kind).group.provider = provider.value;
            build();
            update();
        };
        model.onchange = () => {
            selection(kind).item.model = model.value;
            if (fixedImageList(kind, provider.value)) showImageNote();
            id.parentElement.hidden = model.value !== 'manual';
            update();
        };
        id.onchange = () => {
            const v = id.value.trim();
            const valid = isLocal(provider.value) ? validLocalModel(v) : /^[-\w.][\w./:@+-]{0,159}$/.test(v);
            selection(kind).item.id = id.value = valid ? v : '';
            if (v && !id.value) toastr.warning(tr('模型 ID 格式不正确，请按服务商提供的 ID 填写。'));
            update();
        };
        base.oninput = () => {
            key.value = '';
            remove.hidden = true;
        };
        base.onchange = () => {
            if (isLocal(provider.value)) return local.changeAddress();
            const value = base.value.trim().replace(/\/$/, '');
            selection(kind).item.baseUrl = base.value = validBase(value) ? value : '';
            if (!base.value && value) toastr.warning(tr('请填写不带密钥或查询参数的公网 HTTPS 根地址。'));
            update();
        };
        block.querySelector('details').onclick = async (e) => {
            const b = e.target.closest('[data-key]');
            if (!e.isTrusted || !b || b.disabled) return;
            const action = b.dataset.key,
                snapshot = routes();
            if (isLocal(provider.value) && (!snapshot[kind].baseUrl || base.value !== snapshot[kind].baseUrl)) return toastr.warning(tr('请先填写接口地址。'));
            if (provider.value === 'custom' && !validBase(snapshot[kind].baseUrl)) return toastr.warning(tr('请先填写接口地址。'));
            if (action === 'save' && !/^[!-~]{8,1024}$/.test(key.value.trim())) return toastr.warning(tr('请检查密钥格式。'));
            const target = snapshot[kind];
            if (action === 'save' && isLocal(target.provider) && target.baseUrl.startsWith('http:') &&
                !/^http:\/\/(?:127\.|localhost\b|\[::1\])/.test(target.baseUrl) &&
                !confirm(tr('此连接使用 HTTP，密钥和图片可能被网络中的其他人读取。建议使用 HTTPS。仍保存到 {0}？', target.baseUrl))) return;
            const label = target.baseUrl ? `${title[kind]} · ${target.baseUrl}` : names[target.provider];
            if (action === 'delete' && !confirm(tr('删除 {0} 的扩展密钥？酒馆原生密钥不会删除。', label))) return;
            const value = action === 'delete' ? null : key.value.trim();
            key.value = '';
            const controls = block.querySelectorAll('button, input, select');
            controls.forEach((x) => (x.disabled = true));
            try {
                const writing = changeCredential(kind, target, value);
                refresh(false);
                await writing;
                toastr.success(action === 'save' ? tr('密钥已保存') : tr('密钥已删除'));
            } catch (error) {
                warn(error);
            } finally {
                controls.forEach((x) => (x.disabled = false));
                refresh(false);
            }
        };
        build();
    }
    output();
    return {
        start,
        clear() {
            root.querySelectorAll('input[type=password]').forEach((k) => (k.value = ''));
        },
        status(state) {
            const { loaded, busy } = credentialStatus();
            retry.hidden = loaded || busy;
            return kinds
                .map((kind) => {
                    const s = state?.states?.[kind];
                    const text = s?.invalid
                        ? tr('请填写有效地址')
                        : busy
                          ? tr('处理中…')
                          : !loaded
                            ? tr('读取失败')
                            : s?.saved
                              ? tr('已保存')
                              : s?.native
                                ? tr('复用酒馆密钥')
                                : s?.optional ? tr('可选 · 未设置') : tr('未配置');
                    const f = fields[kind];
                    f.summary.textContent = tr('API 密钥 · ') + text;
                    f.remove.hidden = !s?.saved;
                    f.remove.disabled = f.store.disabled = busy || !loaded;
                    f.store.textContent = s?.saved ? tr('更新密钥') : tr('保存密钥');
                    f.key.placeholder = s?.saved ? tr('留空不变，输入新密钥可更新') : tr('输入 API 密钥');
                    return `${label(kind)} · ${text}`;
                })
                .join('\n');
        },
    };
}