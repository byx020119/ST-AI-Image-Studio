import { tr } from './i18n.js';

// A standard, single-sampler checkpoint graph. Never evaluate imported code or
// forward an opaque workflow (it could contain API calls, files or extra jobs).
const node = (class_type, inputs) => ({ class_type, inputs });
function builtIn(image) {
    const graph = {
        1: node('CheckpointLoaderSimple', { ckpt_name: '' }),
        2: node('CLIPTextEncode', { text: '', clip: ['1', 1] }),
        3: node('CLIPTextEncode', { text: '', clip: ['1', 1] }),
        4: node('EmptyLatentImage', { width: 768, height: 1024, batch_size: 1 }),
        5: node('KSampler', {
            model: ['1', 0],
            positive: ['2', 0],
            negative: ['3', 0],
            latent_image: ['4', 0],
            seed: 0,
            steps: 24,
            cfg: 6,
            sampler_name: 'euler',
            scheduler: 'normal',
            denoise: 1,
        }),
        6: node('VAEDecode', { samples: ['5', 0], vae: ['1', 2] }),
        7: node('SaveImage', { images: ['6', 0], filename_prefix: 'AIS' }),
    };
    if (image) {
        graph[8] = node('LoadImage', { image: '' });
        graph[9] = scale('8');
        graph[4] = node('VAEEncode', { pixels: ['9', 0], vae: ['1', 2] });
    }
    return graph;
}
function scale(id) {
    return node('ImageScale', { image: [id, 0], width: 768, height: 1024, upscale_method: 'lanczos', crop: 'center' });
}
function requireGraph(ok) {
    if (!ok) throw Error(tr('请使用标准 ComfyUI API JSON：单检查点、正负 CLIP、单 KSampler、一个图片输出。'));
}
const record = (value) => value && typeof value === 'object' && !Array.isArray(value);
const number = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const types = new Set([
    'CheckpointLoaderSimple',
    'CLIPTextEncode',
    'EmptyLatentImage',
    'KSampler',
    'VAEDecode',
    'SaveImage',
    'PreviewImage',
    'LoadImage',
    'ImageScale',
    'VAEEncode',
    'LoraLoader',
    'CLIPSetLastLayer',
    'ControlNetLoader',
    'ControlNetApplyAdvanced',
    'Canny',
    'IPAdapterUnifiedLoader',
    'IPAdapter',
    'IPAdapterAdvanced',
]);
const modelFile = (name) =>
    typeof name === 'string' && /^[^:\x00-\x1f]{1,240}$/.test(name) && !name.split(/[\\/]/).some((p) => !p || p === '.' || p === '..');
const presets = [
    'LIGHT - SD1.5 only (low strength)',
    'STANDARD (medium strength)',
    'VIT-G (medium strength)',
    'PLUS (high strength)',
    'PLUS FACE (portraits)',
    'FULL FACE - SD1.5 only (portraits stronger)',
];
const limit = 72;

// Walk backwards from the sole output. Only copy recognised inputs. Replace all
// positive text, source filenames, batch sizes and output paths *before* saving.
export function parseWorkflow(raw) {
    const source = record(raw?.prompt) ? raw.prompt : raw;
    requireGraph(record(source));
    const entries = Object.entries(source);
    requireGraph(entries.length >= 7 && entries.length <= limit);
    for (const [id, n] of entries) requireGraph(/^\d{1,9}$/.test(id) && types.has(n?.class_type) && record(n.inputs));
    const one = (...classes) => {
        const matches = entries.filter(([, n]) => classes.includes(n.class_type));
        requireGraph(matches.length === 1);
        return matches[0][0];
    };
    const out = one('SaveImage', 'PreviewImage'),
        sampler = one('KSampler'),
        loader = one('CheckpointLoaderSimple');
    const graph = {};
    const copy = (id, args) => {
        graph[id] = node(source[id].class_type, args);
    };
    const resolve = (link, slot, ...classes) => {
        requireGraph(
            Array.isArray(link) &&
                link.length === 2 &&
                typeof link[0] === 'string' &&
                link[1] === slot &&
                Object.hasOwn(source, link[0]) &&
                classes.includes(source[link[0]].class_type),
        );
        return link[0];
    };
    const output = source[out].inputs;
    const decode = resolve(output.images, 0, 'VAEDecode');
    const d = source[decode].inputs;
    requireGraph(resolve(d.samples, 0, 'KSampler') === sampler && resolve(d.vae, 2, 'CheckpointLoaderSimple') === loader);
    copy(out, { images: output.images, ...(source[out].class_type === 'SaveImage' ? { filename_prefix: 'AIS' } : {}) });
    copy(decode, { samples: d.samples, vae: d.vae });
    copy(loader, { ckpt_name: '' });
    const s = source[sampler].inputs;
    // Every distinct connected LoadImage is one numbered input. A shared
    // node is uploaded once, even if several conditioners reuse its output.
    const roles = new Map(),
        sizes = new Set();
    function imageInput(link, role) {
        let id = resolve(link, 0, 'LoadImage', 'ImageScale', 'Canny');
        if (source[id].class_type === 'Canny') {
            requireGraph(role === 'ControlNet');
            const { image, low_threshold, high_threshold } = source[id].inputs;
            requireGraph(number(low_threshold, 0, 1) && number(high_threshold, low_threshold, 1));
            copy(id, { image, low_threshold, high_threshold });
            id = resolve(image, 0, 'LoadImage', 'ImageScale');
        }
        if (source[id].class_type === 'ImageScale') {
            const { image, crop, upscale_method } = source[id].inputs;
            const load = resolve(image, 0, 'LoadImage');
            requireGraph(
                ['center', 'disabled'].includes(crop) &&
                    ['nearest-exact', 'bilinear', 'area', 'bicubic', 'lanczos'].includes(upscale_method),
            );
            copy(id, { ...scale(load).inputs, crop, upscale_method });
            sizes.add(id);
            id = load;
        }
        copy(id, { image: '' });
        if (!roles.has(id)) roles.set(id, new Set());
        roles.get(id).add(role);
        return id;
    }
    // ControlNet links must preserve both branches of the same conditioning chain.
    let pos = s.positive,
        neg = s.negative;
    const controls = new Set();
    while (source[resolve(pos, 0, 'ControlNetApplyAdvanced', 'CLIPTextEncode')].class_type === 'ControlNetApplyAdvanced') {
        const id = resolve(neg, 1, 'ControlNetApplyAdvanced');
        requireGraph(id === pos[0] && !controls.has(id));
        controls.add(id);
        const { positive, negative, control_net, image, strength, start_percent, end_percent, vae } = source[id].inputs;
        requireGraph(
            number(strength, 0.001, 10) && number(start_percent, 0, 1) && number(end_percent, 0, 1) && start_percent < end_percent,
        );
        const control = resolve(control_net, 0, 'ControlNetLoader');
        const { control_net_name } = source[control].inputs;
        requireGraph(modelFile(control_net_name));
        copy(control, { control_net_name });
        if (vae !== undefined) requireGraph(resolve(vae, 2, 'CheckpointLoaderSimple') === loader);
        imageInput(image, 'ControlNet');
        copy(id, { positive, negative, control_net, image, strength, start_percent, end_percent, ...(vae ? { vae } : {}) });
        pos = positive;
        neg = negative;
    }
    const positive = resolve(pos, 0, 'CLIPTextEncode'),
        negative = resolve(neg, 0, 'CLIPTextEncode');
    const token = (name) => typeof name === 'string' && /^[\w-]{1,80}$/.test(name);
    requireGraph(positive !== negative && token(s.sampler_name) && token(s.scheduler));
    const seen = new Set();
    function trace(link, clip) {
        const id = resolve(
            link,
            link?.[1],
            'CheckpointLoaderSimple',
            'LoraLoader',
            'CLIPSetLastLayer',
            'IPAdapterUnifiedLoader',
            'IPAdapter',
            'IPAdapterAdvanced',
        );
        const { class_type: type, inputs } = source[id];
        requireGraph(clip ? !type.startsWith('IPAdapter') : type !== 'CLIPSetLastLayer');
        requireGraph(link[1] === (clip && type !== 'CLIPSetLastLayer' ? 1 : 0) && !seen.has(id));
        if (graph[id]) return;
        seen.add(id);
        if (type === 'IPAdapterUnifiedLoader') {
            const { model, preset } = inputs;
            requireGraph(presets.includes(preset) && inputs.ipadapter === undefined);
            trace(model, false);
            copy(id, { model, preset });
        } else if (type === 'IPAdapter' || type === 'IPAdapterAdvanced') {
            const { model, ipadapter, image, weight, start_at, end_at, weight_type, combine_embeds, embeds_scaling } = inputs;
            requireGraph(!('attn_mask' in inputs || 'image_negative' in inputs || 'clip_vision' in inputs));
            requireGraph(
                number(weight, -1, type === 'IPAdapter' ? 3 : 5) &&
                    weight !== 0 &&
                    number(start_at, 0, 1) &&
                    number(end_at, 0, 1) &&
                    start_at < end_at,
            );
            trace(model, false);
            const unified = resolve(ipadapter, 1, 'IPAdapterUnifiedLoader');
            trace([unified, 0], false);
            imageInput(image, 'IPAdapter');
            const args = { model, ipadapter, image, weight, start_at, end_at, weight_type };
            if (type === 'IPAdapterAdvanced') {
                requireGraph(typeof weight_type === 'string' && /^[a-z -]{1,48}$/.test(weight_type));
                requireGraph(['concat', 'add', 'subtract', 'average', 'norm average'].includes(combine_embeds));
                requireGraph(['V only', 'K+V', 'K+V w/ C penalty', 'K+mean(V) w/ C penalty'].includes(embeds_scaling));
                Object.assign(args, { combine_embeds, embeds_scaling });
            } else requireGraph(['standard', 'prompt is more important', 'style transfer'].includes(weight_type));
            copy(id, args);
        } else if (type === 'LoraLoader') {
            const { model, clip: text, lora_name, strength_model, strength_clip } = inputs;
            requireGraph(modelFile(lora_name) && number(strength_model, -10, 10) && number(strength_clip, -10, 10));
            trace(model, false);
            trace(text, true);
            copy(id, { model, clip: text, lora_name, strength_model, strength_clip });
        } else {
            requireGraph(clip && Number.isInteger(inputs.stop_at_clip_layer) && number(inputs.stop_at_clip_layer, -24, -1));
            trace(inputs.clip, true);
            copy(id, { clip: inputs.clip, stop_at_clip_layer: inputs.stop_at_clip_layer });
        }
        seen.delete(id);
    }
    trace(s.model, false);
    for (const id of [positive, negative]) {
        const { clip, text } = source[id].inputs;
        trace(clip, true);
        requireGraph(typeof text === 'string' && text.length <= 32000);
        copy(id, { clip, text: id === positive ? '' : text });
    }
    const latent = resolve(s.latent_image, 0, 'EmptyLatentImage', 'VAEEncode');
    const image = source[latent].class_type === 'VAEEncode';
    let load, resize;
    if (image) {
        const { pixels, vae } = source[latent].inputs;
        requireGraph(resolve(vae, 2, 'CheckpointLoaderSimple') === loader);
        load = imageInput(pixels, 'base');
        resize = pixels[0];
        if (resize === load) {
            resize = String(Math.max(...Object.keys(source).map(Number)) + 1);
            requireGraph(resize.length <= 9 && entries.length < limit);
            graph[resize] = scale(load);
        }
        copy(latent, { pixels: [resize, 0], vae });
    } else {
        copy(latent, { width: 768, height: 1024, batch_size: 1 });
    }
    copy(sampler, {
        seed: 0,
        steps: 24,
        cfg: 6,
        denoise: 1,
        model: s.model,
        positive: s.positive,
        negative: s.negative,
        latent_image: s.latent_image,
        sampler_name: s.sampler_name,
        scheduler: s.scheduler,
    });
    requireGraph(roles.size <= 10 && entries.every(([id]) => graph[id]));
    const loads = [...roles.keys()].sort((a, b) => Number(a) - Number(b));
    if (load) loads.unshift(...loads.splice(loads.indexOf(load), 1));
    sizes.add(resize || latent);
    return { graph, image: loads.length > 0, out, sampler, positive, loader, load, loads, roles, sizes };
}

export const workflowKey = (count) => (count === 0 ? 'text' : count === 1 ? 'image' : String(count));
export function workflowInputs(workflows, count) {
    const custom = workflows?.[workflowKey(count)];
    requireGraph(Number.isInteger(count) && count >= 0 && count <= 10 && (count < 2 || custom));
    const flow = parseWorkflow(custom ?? builtIn(count === 1));
    requireGraph(flow.loads.length === count);
    return flow;
}
export function prepareWorkflow(job, params, count) {
    const flow = workflowInputs(job.workflows, count);
    const { graph, loader, positive, sampler, sizes } = flow;
    graph[loader].inputs.ckpt_name = job.model;
    graph[positive].inputs.text = job.prompt;
    const { width, height, steps, cfg, denoise } = params;
    for (const id of sizes) Object.assign(graph[id].inputs, { width, height });
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    Object.assign(graph[sampler].inputs, { seed, steps, cfg, denoise: flow.load ? denoise : 1 });
    return flow;
}
