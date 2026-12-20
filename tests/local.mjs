// Node 22.15+. No services, GPU, network access or real credentials required.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
const stubs = new Map([
    ['/scripts/i18n.js', `export const getCurrentLocale=()=> 'en'`],
    ['/scripts/secrets.js', 'export const SECRET_KEYS={}, secret_state={}'],
    ['/scripts/user.js', `export const accountsEnabled=false, getCurrentUserHandle=()=> 'test'`],
    [
        '/scripts/utils.js',
        `export const getBase64Async=async b=>'data:image/png;base64,'+Buffer.from(await b.arrayBuffer()).toString('base64')`,
    ],
    [
        './browser-media.js',
        `export const references=async job=>job.images,host=(...args)=>globalThis.host(...args),
        asBlob=s=>new Blob([Buffer.from(s.split(',')[1],'base64')],{type:'image/jpeg'})`,
    ],
]);
registerHooks({
    resolve(spec, ctx, next) {
        if (stubs.has(spec)) return { url: 'data:text/javascript,' + encodeURIComponent(stubs.get(spec)), shortCircuit: true };
        return next(spec, ctx);
    },
});
const { localBase, localDefaults, validLocalModel, localNotice } = await import('../local-images.js');
const { prepareWorkflow, parseWorkflow } = await import('../comfy-workflow.js');
const { generate, changeCredential, loadCredentials, probeLocal, connectionState } = await import('../browser-service.js');
const { outputFields, maxReferences } = await import('../provider-options.js');
const timer = setTimeout;
globalThis.setTimeout = (fn, ms, ...args) => timer(fn, ms === 3000 ? 1 : ms, ...args);
const model = 'summer/海边 2.0 [123abc].safetensors',
    prompt = '  Sea breeze\n{prompt} $&  ',
    image = 'data:image/jpeg;base64,/9j/2Q==';
const keyFile = '/user/files/ais-api-keys-v1.bin',
    key = 'fake-local-test';
let file = null;
globalThis.host = (path, body) => {
    if (path === '/api/files/verify') return Response.json({ [keyFile]: file !== null });
    if (path === '/api/files/upload') file = Buffer.from(body.data, 'base64').toString();
    else if (path === '/api/files/delete') file = null;
    else assert.fail('Unexpected host request');
    return Response.json({ path: keyFile });
};
const calls = [];
let respond, expectedKey;
globalThis.fetch = async (url, opts) => {
    if (url === keyFile) return new Response(file, { status: file ? 200 : 404 });
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.referrerPolicy, 'no-referrer');
    assert.equal(opts.headers.Authorization, expectedKey);
    assert(!opts.headers['X-CSRF-Token']);
    const body = typeof opts.body === 'string' ? JSON.parse(opts.body) : opts.body;
    const path = new URL(url).pathname;
    calls.push({ path, url, body, method: opts.method });
    return respond(path, body);
};
const route = (provider) => ({ provider, baseUrl: localDefaults[provider], model });
const run = (provider, images = [], overrides = {}, valid = () => true, progress) => {
    const options = Object.fromEntries(Object.entries(outputFields(route(provider))).map(([k, [, v]]) => [k, v]));
    return generate({ ...route(provider), prompt, images, options, ...overrides }, valid, new AbortController().signal, progress);
};
for (const url of [
    'http://127.0.0.1:8188',
    'http://localhost:8001',
    'http://[::1]:8188',
    'http://192.168.2.7:8188',
    'http://10.0.0.9:7860',
    'http://172.31.2.1',
    'http://100.70.0.1:7860',
    'https://gpu.example.net:8443/api',
])
    assert.equal(localBase('comfy', url + '/'), url);
for (const url of [
    'https://a.example/v1?key=bad',
    'http://127.0.0.1:1#bad',
    'http://bad.local',
    'http://0.0.0.0:8188',
    'http://127.1',
    'http://127.0.0.1.example.net',
    'http://172.32.0.1',
    'http://169.254.1.2',
    'https://user:pass@host',
    'https://host/../a',
    'http://localhost:65536',
    'http://10.5.1.1/%2f',
    'http://gpu.example.net',
    'file:///not-allowed',
])
    assert.throws(() => localBase('comfy', url));
assert.equal(localBase('localai', 'http://localhost:8080'), 'http://localhost:8080/v1');
assert(validLocalModel(model));
for (const name of ['..\\invalid', 'file:///a', 'https://bad.test/', '/absolute/model', 'a/../b', 'a\nb']) assert(!validLocalModel(name));
await loadCredentials();
for (const provider of Object.keys(localDefaults)) {
    const image = route(provider);
    assert.equal(maxReferences(image), provider === 'localai' ? 10 : 1);
    assert.equal(connectionState({ image }).image, true);
    assert(!connectionState({ vision: image }).vision);
    assert(!connectionState({ image: { ...image, provider: 'custom' } }).image);
    respond = (path) =>
        Response.json(
            {
                '/system_stats': { system: {} },
                '/object_info/CheckpointLoaderSimple': {
                    CheckpointLoaderSimple: { input: { required: { ckpt_name: [[model, model, '../bad']] } } },
                },
                '/sdapi/v1/options': { sd_model_checkpoint: model },
                '/sdapi/v1/sd-models': [{ title: model }],
                '/v1/models': { data: [{ id: model }] },
            }[path],
        );
    await probeLocal(image, false);
    assert.deepEqual(await probeLocal(image, true), [model]);
}
assert(calls.every((c) => c.method === 'GET'));
const before = calls.length;
await assert.rejects(run('webui', [], { model: null }), /Refresh and select/);
for (const provider of Object.keys(localDefaults)) {
    await assert.rejects(run(provider, Array(11).fill(image)), /reference count/);
    if (provider !== 'localai') await assert.rejects(run(provider, [image, image]), /reference count/);
    await assert.rejects(run(provider, [], { options: { size: '32000x32000' } }), /settings/);
    await assert.rejects(run(provider, [], { model: '../bad' }));
}
assert.equal(calls.length, before);
const png = Buffer.from('89504e470d0a1a0a', 'hex');
let uploadName,
    graph,
    history = 0;
function comfy(path, body) {
    if (path === '/upload/image') {
        assert.equal(body.get('type'), 'input');
        assert.equal(body.get('overwrite'), 'false');
        uploadName = body.get('image').name;
        return Response.json({ name: uploadName, type: 'input', subfolder: '' });
    }
    if (path === '/prompt') {
        graph = body.prompt;
        return Response.json({ prompt_id: 'one', node_errors: {} });
    }
    if (path === '/history/one') {
        if (!history++) return Response.json({});
        return Response.json({
            one: { status: { completed: true }, outputs: { 7: { images: [{ filename: 'test 1.png', type: 'output', subfolder: '' }] } } },
        });
    }
    assert.equal(path, '/view');
    return new Response(png);
}
respond = comfy;
const timeline = [];
assert.equal((await run('comfy',[],{},undefined,stage=>timeline.push(stage))).format, 'png');
assert.deepEqual(timeline,['Preparing image request','Checking image settings','Generation request','Submitted · Waiting for generation','Image download','Image processing']);
assert.equal(graph[2].inputs.text, prompt);
assert.equal(graph[1].inputs.ckpt_name, model);
assert.equal(graph[4].inputs.batch_size, 1);
assert.equal(graph[5].inputs.denoise, 1);
assert.equal(uploadName, undefined);
assert.equal(new URL(calls.at(-1).url).searchParams.get('filename'), 'test 1.png');
const imported = structuredClone(graph);
imported[7].inputs.filename_prefix = 'old path';
imported[3].inputs.text = 'soft contrast';
imported[5].inputs.sampler_name = 'dpmpp_2m';
imported[4].inputs.batch_size = 6;
imported[10] = {
    class_type: 'LoraLoader',
    inputs: { model: ['1', 0], clip: ['1', 1], lora_name: 'example.safetensors', strength_clip: 1, strength_model: 1 },
};
imported[5].inputs.model = ['10', 0];
imported[2].inputs.clip = imported[3].inputs.clip = ['10', 1];
const cleaned = parseWorkflow({ prompt: imported }).graph;
assert.equal(cleaned[2].inputs.text, '');
assert.equal(cleaned[1].inputs.ckpt_name, '');
assert.equal(cleaned[7].inputs.filename_prefix, 'AIS');
await run('comfy', [], { workflows: { text: cleaned } });
assert.equal(graph[5].inputs.sampler_name, 'dpmpp_2m');
assert.equal(graph[4].inputs.batch_size, 1);
assert.equal(graph[3].inputs.text, 'soft contrast');
assert.equal(graph[2].inputs.text, prompt);
assert.equal((await run('comfy', [image])).format, 'png');
assert.equal(graph[8].inputs.image, uploadName);
assert.equal(graph[5].inputs.denoise, 0.55);
assert.equal(graph[4].class_type, 'VAEEncode');
const bare = structuredClone(graph);
delete bare[9];
bare[4].inputs.pixels = ['8', 0];
assert(parseWorkflow(bare).image);
assert(!JSON.stringify(parseWorkflow(bare).graph).includes(uploadName));
assert.throws(() => parseWorkflow({ nodes: [] }));
assert.throws(() => parseWorkflow({ ...graph, 11: { class_type: 'Other', inputs: {} } }));
assert.throws(() => prepareWorkflow({ workflows: { image: cleaned } }, {}, 1));
const start = calls.length;
await assert.rejects(run('comfy', [image], { workflows: { image: cleaned } }), /Invalid workflow/);
assert.equal(calls.length, start);
await assert.rejects(run('comfy', [image], {}, () => !calls.slice(start).some((c) => c.path === '/upload/image')));
assert.equal(calls.length, start + 1);
respond = () => Response.json({ name: 'another-file.jpg', type: 'input', subfolder: '' });
await assert.rejects(run('comfy', [image]), /automatic retry/);
assert.deepEqual(
    calls.slice(start + 1).map((c) => c.path),
    ['/upload/image'],
);
for (const entry of [{ status: { status_str: 'error' } }, { outputs: { 7: { images: [{ filename: '../other.png', type: 'output' }] } } }]) {
    const count = calls.length;
    respond = (path, body) => (path.startsWith('/history/') ? Response.json({ one: entry }) : comfy(path, body));
    await assert.rejects(run('comfy'), /automatic retry/);
    assert.deepEqual(
        calls.slice(count).map((c) => c.path),
        ['/prompt', '/history/one'],
    );
}
respond = (path,body) => path.startsWith('/history/') ? Response.json({one:{status:{messages:[['execution_error', {exception_type:'RuntimeError',exception_message:'Insufficient VRAM',current_inputs:['hidden']}]]}}}) : comfy(path,body);
await assert.rejects(run('comfy'),e=>e.taskId==='one' && /Insufficient VRAM/.test(e.details) && !e.details.includes('hidden'));
respond = () => Response.json({detail:[{msg:'invalid size',input:'hidden'}]},{status:422});
const syncStages=[];
await assert.rejects(run('webui',[],{},undefined,s=>syncStages.push(s)), e=>/invalid size/.test(e.details) && !e.details.includes('hidden'));
assert(!syncStages.some(s=>s.includes('Submitted')) && syncStages.at(-1).includes('Waiting for response'));
const refs = Array.from({ length: 10 }, (_, i) => 'data:image/jpeg;base64,' + Buffer.from([255, 216, i, 217]).toString('base64'));
const pair = JSON.parse(readFileSync(new URL('../docs/workflows/dual-ipadapter.json', import.meta.url)));
const trio = structuredClone(pair);
trio[14] = { class_type: 'ControlNetLoader', inputs: { control_net_name: 'depth.safetensors' } };
trio[15] = {
    class_type: 'ControlNetApplyAdvanced',
    inputs: {
        positive: ['2', 0],
        negative: ['3', 0],
        image: ['13', 0],
        control_net: ['14', 0],
        strength: 0.8,
        start_percent: 0,
        end_percent: 1,
    },
};
trio[13] = { class_type: 'LoadImage', inputs: { image: 'discard.jpg' } };
trio[5].inputs.positive = ['15', 0];
trio[5].inputs.negative = ['15', 1];
const workflows = { 2: parseWorkflow(pair).graph, 3: parseWorkflow(trio).graph };
assert.equal(maxReferences({ provider: 'comfy', workflows }), 3);
assert.deepEqual(parseWorkflow(workflows[3]).loads, ['8', '10', '13']);
assert(!JSON.stringify(workflows).includes('discard.jpg'));
const target = { request: { ...route('comfy'), workflows } };
assert.match(localNotice(target, 3, 2, 'edit').notice, /Image 3 → Base #8.*Image 1 → IPAdapter #10.*Image 2 → ControlNet #13/);
assert.match(localNotice(target, 4, 0).error, /No workflow/);
assert.throws(() => parseWorkflow({ ...pair, 50: trio[13] }));
const broken = structuredClone(trio);
broken[15].inputs.positive = ['15', 0];
broken[15].inputs.negative = ['15', 1];
assert.throws(() => parseWorkflow(broken));
const unbased = structuredClone(trio);
unbased[4] = structuredClone(cleaned[4]);
delete unbased[8];
delete unbased[9];
assert.match(localNotice({ request: { ...route('comfy'), workflows: { 2: unbased } } }, 2, 0, 'edit').error, /VAEEncode/);
const uploads = [];
respond = async (path, body) => {
    if (path === '/upload/image') {
        const file = body.get('image');
        uploads.push([file.name, new Uint8Array(await file.arrayBuffer())[2]]);
    }
    return comfy(path, body);
};
await run('comfy', refs.slice(0, 3), { workflows, primary: 2, requireBase: true });
assert.deepEqual(
    uploads.map((x) => x[1]),
    [2, 0, 1],
);
assert.deepEqual(
    [8, 10, 13].map((id) => graph[id].inputs.image),
    uploads.map((x) => x[0]),
);
assert.equal(graph[2].inputs.text, prompt);
assert.equal(graph[5].inputs.denoise, 0.55);
assert.equal(workflows[2][8].inputs.image, '');
const ten = structuredClone(pair);
for (let i = 0; i < 8; i++) {
    ten[20 + i] = structuredClone(pair[10]);
    ten[30 + i] = structuredClone(pair[12]);
    ten[30 + i].inputs.model = ten[5].inputs.model;
    ten[30 + i].inputs.image = [String(20 + i), 0];
    ten[5].inputs.model = [String(30 + i), 0];
}
await run('comfy', refs, { workflows: { 10: ten } });
assert.deepEqual(
    uploads.slice(-10).map((x) => x[1]),
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
);
const prior = calls.length;
await assert.rejects(run('comfy', refs.slice(0, 2), { workflows: { 3: trio } }), /Invalid workflow/);
await assert.rejects(run('comfy', refs.slice(0, 2), { workflows: { 2: unbased }, requireBase: true }), /VAEEncode/);
assert.equal(calls.length, prior);
respond = (path, body) => (calls.length === prior + 2 ? new Response('', { status: 503 }) : comfy(path, body));
await assert.rejects(run('comfy', refs.slice(0, 3), { workflows }), /automatic retry/);
assert.deepEqual(
    calls.slice(prior).map((x) => x.path),
    ['/upload/image', '/upload/image'],
);
console.log('PASS ComfyUI exact slots, IPAdapter/ControlNet, 10 uploads, base remapping and fail-closed partial upload.');
respond = () => Response.json({ images: [image] });
await run('webui', [], { model: '' });
assert.equal(calls.at(-1).path, '/sdapi/v1/txt2img');
assert.equal(calls.at(-1).body.override_settings, undefined);
await changeCredential('image', route('webui'), 'demo:password');
expectedKey = 'Basic ' + btoa('demo:password');
await run('webui', [image]);
const sd = calls.at(-1);
assert.equal(sd.path, '/sdapi/v1/img2img');
assert.equal(sd.body.prompt, prompt);
assert.deepEqual(sd.body.init_images, [image]);
assert.equal(sd.body.override_settings.sd_model_checkpoint, model);
assert(sd.body.override_settings_restore_afterwards);
assert.equal(sd.body.denoising_strength, 0.55);
const controlNet = [
    { model: 'pose', module: 'openpose', weight: 0.75 },
    { model: 'edge', module: 'canny', weight: 1 },
];
assert.equal(maxReferences({ provider: 'webui', controlNet }), 3);
let units = 2;
respond = (path) =>
    Response.json(
        {
            '/sdapi/v1/options': {},
            '/controlnet/settings': { control_net_unit_count: units },
            '/controlnet/model_list': { model_list: ['None', 'pose', 'edge'] },
            '/controlnet/module_list': { module_list: ['openpose', 'canny'] },
            '/sdapi/v1/img2img': { images: [image] },
        }[path],
    );
const available = await probeLocal(route('webui'), 'controlnet');
assert.equal(available.limit, 2);
assert.deepEqual(available.models, ['pose', 'edge']);
await run('webui', refs.slice(0, 3), { controlNet, primary: 2 });
const payload = calls.at(-1).body;
assert.deepEqual(payload.init_images, [refs[2]]);
assert.equal(payload.prompt, prompt);
const applied = payload.alwayson_scripts.controlnet.args;
assert.deepEqual(
    applied.map((x) => x.image),
    refs.slice(0, 2).map((x) => x.split(',')[1]),
);
assert.deepEqual(
    applied.map(({ model, module, weight }) => ({ model, module, weight })),
    controlNet,
);
const mark = calls.length;
units = 1;
await assert.rejects(run('webui', refs.slice(0, 3), { controlNet }), /No images sent/);
await assert.rejects(run('webui', refs.slice(0, 2), { controlNet: [{ ...controlNet[0], model: 'stale' }] }), /No images sent/);
assert(calls.slice(mark).every((c) => c.method === 'GET'));
expectedKey = undefined;
respond = () => Response.json({ images: [image] });
await run('webui', [], { baseUrl: 'http://127.0.0.1:7861' });
await changeCredential('image', route('localai'), key);
expectedKey = 'Bearer ' + key;
respond = () => Response.json({ data: [{ b64_json: png.toString('base64') }] });
await run('localai');
assert.equal(calls.at(-1).path, '/v1/images/generations');
assert.equal(calls.at(-1).body.response_format, 'b64_json');
await run('localai', [image]);
assert.equal(calls.at(-1).path, '/v1/images/edits');
assert(calls.at(-1).body.get('image') instanceof Blob);
assert.equal(calls.at(-1).body.get('prompt'), prompt);
await run('localai', refs);
const multipart = calls.at(-1).body;
assert.equal(multipart.get('image'), null);
assert.deepEqual(
    await Promise.all(multipart.getAll('image[]').map(async (f) => new Uint8Array(await f.arrayBuffer())[2])),
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
);
console.log('PASS ControlNet live capacity and per-unit binding, local Images API ordered 10-part edits.');
const last = calls.length;
respond = () => new Response(key, { status: 401 });
await assert.rejects(run('localai', [image]), (e) => !e.message.includes(key) && /automatic retry/.test(e.message));
assert.equal(calls.length, last + 1);
file = null;
await assert.rejects(run('webui', [], { baseUrl: 'http://127.0.0.1:7861' }));
assert.equal(calls.length, last + 1);
console.log(
    'PASS local URL and model guards, discovery, ComfyUI graphs and history, SD overrides, local Images API, isolated optional keys, no fallback.',
);
