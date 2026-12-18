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
        `export const preview=async()=>true,host=(path,body)=>globalThis.native(path,body),references=async job=>job.images,asBlob=s=>new Blob([Buffer.from(s.split(',')[1],'base64')],{type:'image/jpeg'})`,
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
    assert.equal(opts.headers.Authorization, 'Bearer ' + key);
    assert(!opts.headers['X-CSRF-Token']);
    if (fail) throw TypeError('failed');
    if (url.endsWith('retention_days=3')) return Response.json({ retention_days: 3, url: 'https://cdn.invalid/temporary' });
    if (url.startsWith(example.baseUrl)) return Response.json({ data: [{ b64_json: '/9j/2Q==' }] });
    assert(url.startsWith('https://api.apimart.ai/v1/'));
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
