// Node 22.15+. Simulated host, fake keys and intercepted providers only.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
const stub = new Map([
    ['/scripts/i18n.js', `export const getCurrentLocale=()=> 'zh-CN'`],
    ['/scripts/secrets.js', `export const SECRET_KEYS={DEEPSEEK:'deep',OPENAI:'oa',OPENROUTER:'or'},secret_state={deep:true}`],
    ['/scripts/user.js', `export const accountsEnabled=true,getCurrentUserHandle=()=>globalThis.account`],
    [
        '/scripts/utils.js',
        `export const getBase64Async=async b=>'data:image/jpeg;base64,'+Buffer.from(await b.arrayBuffer()).toString('base64')`,
    ],
    [
        './browser-media.js',
        `export const preview=async()=>true,host=(path,body)=>globalThis.native(path,body),references=async job=>job.images,
        folderFiles=async folder=>globalThis.files(folder),galleryDigest=async ref=>globalThis.digest(ref),
        asBlob=s=>new Blob([Buffer.from(s.split(',')[1],'base64')],{type:'image/jpeg'})`,
    ],
]);
registerHooks({
    resolve(spec, ctx, next) {
        if (stub.has(spec)) return { url: 'data:text/javascript,' + encodeURIComponent(stub.get(spec)), shortCircuit: true };
        return next(spec, ctx);
    },
});
const root = new URL('../', import.meta.url);
for (const f of readdirSync(root).filter((f) => f.endsWith('.js')))
    assert.doesNotMatch(readFileSync(new URL(f, root), 'utf8'), /\/api\/(?:plugins\/|secrets\/)|\/proxy\//);
globalThis.account = 'one';
const { generate, connectionState, changeCredential, recognize, loadCredentials } = await import('../browser-service.js');
const { credentialFile } = await import('../credentials.js');
const original = setTimeout;
globalThis.setTimeout = (fn, ms, ...args) => original(fn, ms === 3000 ? 1 : ms, ...args);
const routes = { image: { provider: 'apimart', model: 'seedream-5-5' }, vision: { provider: 'deepseek', model: 'deepseek-flash' } };
const key = 'mock-not-a-key',
    path = '/user/files/ais-api-keys-v1.bin',
    image = 'data:image/jpeg;base64,/9j/2Q==';
const example = { provider: 'custom', baseUrl: 'https://example.invalid/v1', model: 'example' };
let file = null,
    fail = false,
    interrupt = false;
const calls = [];
const routerBase = 'https://openrouter.ai/api/v1',
    routerKey = 'mock-router-only';
let routerReply = () => Response.json({ data: [{ b64_json: '/9j/2Q==' }] });
let marketReply;
globalThis.native = (api, body) => {
    if (api === '/api/files/verify') return Response.json({ [path]: file !== null });
    if (api === '/api/files/delete') {
        assert.equal(body.path, path);
        file = null;
        return Response.json({});
    }
    if (api === '/api/files/upload') {
        assert.equal('/user/files/' + body.name, path);
        file = Buffer.from(body.data, 'base64').toString();
        if (interrupt) throw Error('lost response');
        return Response.json({ path });
    }
    assert.equal(api, '/api/backends/chat-completions/generate');
    assert.equal(body.chat_completion_source, 'deepseek');
    if (body.messages.length === 2) {
        assert.equal(body.messages[0].role, 'system');
        assert.equal(body.messages[0].content, 'Compare the visible result');
        assert.equal(body.max_tokens, 2048);
        assert.equal(body.messages[1].content[0].image_url.url, image);
        assert.equal(body.messages[1].content[1].text, '  Final prompt\n  ');
        return Response.json({ choices: [{ message: { content: '[MISS] Wrong hand' }, finish_reason: 'length' }] });
    }
    assert.equal(body.max_tokens, 1024);
    assert.equal(body.messages.length, 1);
    assert.equal(body.messages[0].content[0].image_url.url, image);
    assert.equal(body.messages[0].content[1].text, 'test');
    return Response.json({ choices: [{ message: { content: 'ok' } }] });
};
globalThis.fetch = async (url, opts) => {
    if (url === '/api/users/me') return Response.json({ handle: globalThis.account });
    if (url === path) {
        assert.equal(opts.cache, 'no-store');
        return new Response(file, { status: file ? 200 : 404 });
    }
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.referrerPolicy, 'no-referrer');
    const body = typeof opts.body === 'string' ? JSON.parse(opts.body) : opts.body;
    calls.push({ url, body });
    if (url === 'https://cdn.invalid/output') {
        assert(!opts.headers);
        return new Response(Uint8Array.from([255, 216, 255, 217]));
    }
    if (url.startsWith(routerBase + '/')) {
        assert.equal(opts.headers.Authorization, 'Bearer ' + routerKey);
        assert.equal(opts.method, 'POST');
        assert.equal(opts.headers['Content-Type'], 'application/json');
        assert(!opts.headers['X-CSRF-Token']);
        if (url === routerBase + '/chat/completions') return Response.json({ choices: [{ message: { content: 'vision OK' } }] });
        assert.equal(url, routerBase + '/images');
        return routerReply();
    }
    assert.equal(opts.headers.Authorization, 'Bearer ' + key);
    assert(!opts.headers['X-CSRF-Token']);
    if (fail) throw TypeError('failed');
    if (url.endsWith('retention_days=3')) return Response.json({ retention_days: 3, url: 'https://cdn.invalid/temporary' });
    if (url.startsWith(example.baseUrl)) return Response.json({ data: [{ b64_json: '/9j/2Q==' }] });
    assert(url.startsWith('https://api.apimart.ai/v1/'));
    if (marketReply) return marketReply(url, body);
    return Response.json(
        body
            ? { data: [{ task_id: 'ok' }] }
            : { data: { status: 'completed', result: { images: [{ url: ['https://cdn.invalid/output'] }] } } },
    );
};
await loadCredentials();
assert.equal(connectionState(routes).image, false);
assert(connectionState(routes).states.vision.native);
const change = (value, route = routes.image) => changeCredential('image', route, value);
await change(key);
assert(file.includes(key));
assert(!JSON.stringify(connectionState(routes)).includes(key));
const second = credentialFile(),
    slot = JSON.stringify(['one', 'apimart', '', 'https://api.apimart.ai/v1']);
await second.load();
assert.equal(second.lookup(slot), key);
globalThis.account = 'two';
assert(!connectionState(routes).image);
await assert.rejects(credentialFile().load());
globalThis.account = 'one';
await change(key + '2');
await assert.rejects(second.write(slot, key), /已变化/);
await assert.rejects(second.verify(slot, key), /未提交/);
await change(key);
await change(key, example);
assert(!connectionState({ image: example, vision: example }).vision);
assert(!connectionState({ image: { ...example, baseUrl: 'https://other.invalid/v1' } }).image);
const signal = new AbortController().signal;
const job = {
    ...routes.image,
    prompt: '  山水\n ',
    images: [image],
    options: { ratio: '9:16', tier: '1K', format: 'jpeg', background: 'auto', moderation: false, watermark: false },
};
for (const model of [
    'seedream-5-5',
    'seedream-5-0-flash',
    'gpt-image-2',
    'gpt-image-2.6-sunburst',
    'gpt-image-2.6-flare',
    'gemini-3.1-flash-image-preview',
    'gemini-nano-banana-3',
    'minimax-h3-image',
    'kling-v4-image',
    'grok-imagine-2.0-ext',
]) {
    const publ = /^kling|^grok/.test(model);
    const options = model.startsWith('kling') ? { ratio: '9:16', tier: '2K' } : model.startsWith('grok') ? { ratio: '9:16' } : job.options;
    const start = calls.length;
    if (publ)
        await assert.rejects(
            generate({ ...job, model, options }, () => true, signal),
            /未提交/,
        );
    assert.equal(calls.length, start);
    const r = await generate({ ...job, model, options, publicUploadCount: publ ? 1 : undefined }, () => true, signal);
    assert.equal(r.format, 'jpg');
    assert.equal(calls.length - start, publ ? 4 : 3);
    const sent = calls.at(-3).body;
    assert.equal(sent.model, model);
    assert.equal(sent.prompt, job.prompt);
    assert.equal(sent.n, 1);
    assert.equal(sent.resolution, model.startsWith('gpt-') ? options.tier.toLowerCase() : options.tier);
    assert.deepEqual(sent.image_urls, [publ ? 'https://cdn.invalid/temporary' : image]);
}
const timeline = [];
let pending = ['pending', 'processing', 'completed'];
marketReply = (url, body) => {
    if (body) return Response.json({data:[{task_id:'task-23'}]});
    assert(url.endsWith('/tasks/task-23?language=zh'));
    return Response.json({data:{status:pending.shift(), result:{images:[{url:['https://cdn.invalid/output']}]}}});
};
await generate(job, () => true, signal, stage=>timeline.push(stage));
assert.deepEqual(timeline,['处理参考图','核对绘图配置','提交绘图','已提交 · 等待生成','已提交 · 排队中','已提交 · 生成中','下载成图','读取成图']);
for (const [payload, status, expected] of [
    [{status:'failed',error:{message:'生成的图片可能涉及版权内容',code:'copyright_review'}},200,/copyright_review[\s\S]*版权/],
    [{status:'failed',fail_reason:'bad dimensions'},200,/bad dimensions/],
    [{status:'failed'},200,/未提供可显示/],
    [{status:'cancelled'},200,/已取消/],
    [{error:{code:422,message:'Invalid dimensions'}},422,/HTTP 422[\s\S]*Invalid dimensions/],
]) {
    const n = calls.length;
    marketReply = (_,body) => body ? Response.json({data:[{task_id:'task-42'}]}) : Response.json(status===200?{data:payload}:payload,{status});
    await assert.rejects(generate(job,()=>true,signal), e=>e.taskId==='task-42' && expected.test(e.message+' '+e.details));
    assert.equal(calls.length,n+2);
}
marketReply = undefined;
console.log('PASS confirmed task progress, localized failure details, missing reason, cancellation and no resubmission.');
const { routerImages } = await import('../openrouter-images.js');
const { outputFields, maxReferences, requiresPublicRefs } = await import('../provider-options.js');
const router = { provider: 'openrouter', model: 'bytedance-seed/seedream-5-5' };
const visionRoute = { ...router, model: 'openai/gpt-4.1-mini' };
const routerJob = { ...job, ...router, options: { ratio: '9:16', tier: '1K' } };
const submit = (overrides) => generate({ ...routerJob, ...overrides }, () => true, signal);
assert(!connectionState({ image: router }).image);
await assert.rejects(submit({}), /保存生图密钥/);
await changeCredential('vision', visionRoute, routerKey);
await loadCredentials();
assert(connectionState({ image: router, vision: visionRoute }).image);
assert.equal(await recognize(visionRoute, image, 'test', signal), 'vision OK');
assert.equal(calls.at(-1).url, routerBase + '/chat/completions');
assert.equal(calls.at(-1).body.messages.length, 1);
const review = { instructions: 'Compare the visible result', live: () => true };
const finalPrompt = '  Final prompt\n  ';
const startCheck = calls.length;
await assert.rejects(recognize(visionRoute, image, finalPrompt, signal, {...review, live:()=>false}), /变化/);
assert.equal(calls.length, startCheck);
assert.equal(await recognize(visionRoute, image, finalPrompt, signal, review), 'vision OK');
assert.equal(calls.length, startCheck + 1);
assert.equal(calls.at(-1).url, routerBase + '/chat/completions');
assert.deepEqual(calls.at(-1).body.messages, [
    {role:'system',content:review.instructions},
    {role:'user',content:[{type:'image_url',image_url:{url:image}}, {type:'text',text:finalPrompt}]},
]);
assert.match(await recognize(routes.vision, image, finalPrompt, signal, review), /Wrong hand[\s\S]*截断/);
console.log('PASS finished image comparison: single request, exact prompt, stale selection, native and direct vision, truncated result.');
assert.equal(Object.keys(routerImages).length, 8);
assert(Object.hasOwn(routerImages, 'google/gemini-3.1-flash-image-preview'));
assert(!Object.hasOwn(routerImages, 'x-ai/grok-imagine-image-2.0'));
const otherImage = 'data:image/jpeg;base64,/9j/AQ==';
for (const model of Object.keys(routerImages)) {
    const route = { ...router, model };
    const gpt = model.startsWith('openai/');
    assert(!requiresPublicRefs(route));
    assert.equal(maxReferences(route), 10);
    const fields = outputFields(route);
    assert.deepEqual(Object.keys(fields), ['ratio', gpt ? 'quality' : 'tier']);
    assert.equal((fields.quality || fields.tier)[1], gpt ? 'medium' : '1K');
    const options = { ratio: '3:4', ...(gpt ? { quality: 'medium' } : { tier: '2K' }) };
    for (const images of [[], [image, otherImage]]) {
        const before = calls.length;
        assert.equal((await submit({ model, images, options })).format, 'jpg');
        assert.equal(calls.length, before + 1);
        assert.deepEqual(calls.at(-1).body, {
            model,
            prompt: job.prompt,
            n: 1,
            response_format: 'b64_json',
            provider: { allow_fallbacks: false },
            aspect_ratio: '3:4',
            ...(gpt ? { quality: 'medium' } : { resolution: '2K' }),
            ...(images.length ? { input_references: images.map((url) => ({ type: 'image_url', image_url: { url } })) } : {}),
        });
    }
}
const beforeRouterRejections = calls.length;
for (const invalid of [
    { model: 'kling-v4-image' },
    { model: 'openai/gpt-image-2' },
    { options: { ratio: 'bad', tier: '1K' } },
    { model: 'x-ai/grok-imagine-image-2.0' },
    { images: Array(11).fill(image) },
    { images: ['https://invalid.example/ref'] },
    { model: 'google/gemini-nano-banana-3', options: { ratio: 'auto', tier: '1K' } },
])
    await assert.rejects(submit(invalid), /未提交/);
assert.equal(calls.length, beforeRouterRejections);
for (const [bytes, format] of [
    [Buffer.from('89504e470d0a1a0a', 'hex'), 'png'],
    [Buffer.from('RIFF0000WEBPVP8 '), 'webp'],
]) {
    routerReply = () => Response.json({ data: [{ b64_json: bytes.toString('base64') }] });
    assert.equal((await submit({})).format, format);
}
for (const [reply, reason] of [
    [() => Response.json({ data: [{ url: 'https://invalid.example/unexpected' }] }), /内嵌图片/],
    [() => Response.json({ error: { code: 402, message: routerKey } }), /余额不足/],
    [() => new Response(routerKey, { status: 429 }), /额度限制/],
    [
        () => {
            throw new TypeError(routerKey);
        },
        /跨域/,
    ],
]) {
    const before = calls.length;
    routerReply = reply;
    await assert.rejects(
        submit({}),
        (err) => reason.test(err.message) && /未自动重试/.test(err.message) && !err.message.includes(routerKey),
    );
    assert.equal(calls.length, before + 1);
}
for (const [reply,expected] of [
    [()=>Response.json({error:{message:'Unsupported image size',code:'invalid_size'}},{status:400}),/invalid_size[\s\S]*Unsupported image size/],
    [()=>Response.json({error:{message:'Provider error',metadata:{raw:JSON.stringify({error:{message:'Insufficient credits'}})}}}),/Insufficient credits/],
    [()=>new Response('Request timed out',{status:504}),/Request timed out/],
    [()=>new Response('<html>private</html>',{status:502}),/^HTTP 502$/],
    [()=>new Response('private'.repeat(5000),{status:502}),/^HTTP 502$/],
    ...[routerKey,'data:image/jpeg;base64,private','Bearer private','https://invalid.example/private','<script>private</script>','prompt: private'].map(message=>[()=>Response.json({error:{message}},{status:400}),/^HTTP 400$/]),
]) {
    routerReply=reply;
    const n=calls.length;
    await assert.rejects(submit({}),e=>expected.test(e.details) && !e.details.includes(routerKey) && !e.details.includes('private'));
    assert.equal(calls.length,n+1);
}
await change(null, router);
assert(!connectionState({ image: router }).image);
assert(connectionState(routes).image);
console.log('PASS OpenRouter: 8 models, text/image input, quality, ordered references, shared vision key, inline output and no fallback.');
await generate({ ...job, ...example, options: { size: '1024x1024' } }, () => true, signal);
assert(calls.at(-1).body.get('image'));
assert.equal(calls.at(-1).url, example.baseUrl + '/images/edits');
const start = calls.length;
fail = true;
await assert.rejects(
    generate(job, () => false, signal),
    /未提交/,
);
assert.equal(calls.length, start);
await assert.rejects(
    generate(job, () => true, signal),
    /未自动重试/,
);
assert.equal(calls.length, start + 1);
assert.equal(await recognize(routes.vision, image, 'test', signal), 'ok');
assert.equal(calls.length, start + 1);
await change(null, example);
await change(null);
assert.equal(file, null);
assert(!connectionState(routes).image);
interrupt = true;
await assert.rejects(change(key), /未确认/);
assert(!connectionState(routes).image);
await loadCredentials();
assert(connectionState(routes).image);
console.log(
    'PASS persistent plaintext, isolation, stale edits, deletion, lost response, 10 models, upload consent, CDN, native vision and no paid retries.',
);
const { removeUnused } = await import('../gallery-delete.js');
const url = '/user/images/测试/x.png',
    item = { source: 'generated', seedream: {}, url };
const deleted = [],
    events = [];
const ctx = {
    getCurrentChatId: () => 'A',
    characters: [{ avatar: 'a.png' }],
    characterId: 0,
    chat: [{ mes: 'test' }],
    eventSource: { emit: (...args) => events.push(args) },
    eventTypes: { MEDIA_ATTACHMENT_DELETED: 'deleted' },
};
const list = [
    { avatar: 'a.png', file_id: 'A', file_name: 'A.jsonl', chat_items: 1 },
    { group: 'g', file_id: 'B', file_name: 'B.jsonl', chat_items: 1 },
];
let branch = { swipe_info: [{ extra: { media: [{ url: encodeURI(url) }] } }] },
    broken = false,
    conflict = false;
globalThis.native = (api, body) => {
    if (api === '/api/chats/recent') return Response.json(list);
    if (api === '/api/chats/get') return Response.json([{}, ...ctx.chat]);
    if (api === '/api/chats/group/get') return Response.json(broken ? [] : [{}, branch]);
    assert.equal(api, '/api/images/delete');
    assert(body.onlyIfUnused);
    if (conflict) throw Object.assign(Error(), { code: 409 });
    deleted.push(body.path);
    return Response.json({});
};
const remove = (items = [item]) => removeUnused(ctx, items, () => true);
assert.equal((await remove()).shared, 1);
branch = {};
broken = true;
await assert.rejects(remove());
broken = false;
await assert.rejects(remove([{ ...item, url: '/user/files/secret.png' }]));
ctx.chat[0].extra = { media: [item] };
assert.equal((await remove()).shared, 1);
delete ctx.chat[0].extra;
conflict = true;
assert.equal((await remove()).shared, 1);
conflict = false;
assert.deepEqual(deleted, []);
assert.equal((await remove([item, item])).removed, 1);
assert.deepEqual(deleted, [url]);
assert.equal(events.length, 1);
console.log('PASS sync deletion: shared swipe, group, invalid paths, incomplete read, 409, duplicate attachment, refresh event.');

const folder = 'Old card';
const rows = Array.from({ length: 12 }, (_, i) => ({ folder, path: `/user/images/${folder}/${i}.jpg` }));
const names = rows.map((x) => x.path.split('/').at(-1));
const batch = (changes = {}) => ({
    kind: 'folder',
    folder,
    rows,
    deleted: new Set(),
    progress() {},
    signal: new AbortController().signal,
    ...changes,
});
const cleanup = (changes, valid = () => true) => removeUnused(ctx, [], valid, batch(changes));
const native = globalThis.native;
let archive = [{}, { swipe_info: [{ extra: { media: [{ url: encodeURI(rows[10].path) }] } }] }];
globalThis.files = (name) => {
    assert.equal(name, folder);
    return names;
};
globalThis.digest = () => 'b'.repeat(64);
globalThis.native = (api, body) => {
    if (api === '/api/images/folders') return Response.json([folder, 'Other']);
    if (api === '/api/chats/search') {
        assert.equal(body.avatar_url, folder + '.png');
        return Response.json([{ file_name: 'kept', message_count: 1 }]);
    }
    if (api === '/api/chats/get' && body.file_name === 'kept') return Response.json(archive);
    return native(api, body);
};
deleted.length = 0;
await assert.rejects(cleanup({ folder: null }));
await assert.rejects(cleanup({ folder: '..' }));
await assert.rejects(cleanup({ rows: rows.slice(0, 9) }));
await assert.rejects(cleanup({ rows: [...rows.slice(1), { folder, path: '/user/images/Other/0.jpg' }] }));
await assert.rejects(cleanup({ signal: AbortSignal.abort() }));
await assert.rejects(cleanup({}, () => false));
archive = [];
await assert.rejects(cleanup());
archive = [{}, { swipe_info: [{ extra: { media: [{ url: encodeURI(rows[10].path) }] } }] }];
globalThis.digest = (ref) => (ref.digest ? 'c' : 'b').repeat(64);
await assert.rejects(cleanup());
assert.deepEqual(deleted, []);
globalThis.digest = () => 'b'.repeat(64);
ctx.getCurrentChatId = () => null;
ctx.characterId = undefined;
ctx.chatMetadata = { chat_backgrounds: [rows[11].path] };
branch = { media: [{ url: rows[1].path }] };
assert.deepEqual(await cleanup(), { removed: 9, shared: 3, failed: 0 });
assert.deepEqual(
    deleted,
    rows.filter((_, i) => ![1, 10, 11].includes(i)).map((x) => x.path),
);
const { editedTail } = await import('../prompt-presets.js');
const tail = '\n\nExact $&\n second line ';
assert.equal(editedTail('a' + tail, 'prefix a' + tail, tail), tail);
assert.equal(editedTail('a' + tail, 'a' + tail + '!', tail), tail + '!');
assert.equal(editedTail('a' + tail, 'a', tail), '');
assert.equal(editedTail('a' + tail, 'new', tail), '');
assert.equal(editedTail(tail, 'fixed only', tail), 'fixed only');
const several = tail + '\n\nsecond preset';
assert.equal(editedTail('body' + several, 'body' + tail, several), tail);
console.log('PASS folder scope, orphaned chat, group, metadata, digest changes, cancel, cross-page cleanup and fixed prompt edits.');
