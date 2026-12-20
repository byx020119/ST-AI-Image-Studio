import { tr } from './i18n.js';
import { chooseGallery, setManualRefs } from './gallery-picker.js';
import { describeFigure, figureFromText } from './body-details.js';

const clean = (x) =>
    String(x || '')
        .replace(/[\r\n<>`{}]/g, '')
        .trim()
        .slice(0, 32);
const key = (x) =>
    String(x || '')
        .normalize('NFKC')
        .trim()
        .toLowerCase();
const sources = { auto: tr('智能匹配'), card: tr('角色卡原始设定'), story: tr('当前剧情状态'), ref: tr('以参考图为准'), custom: tr('自定义要求') };
const unique = (a) => [...new Set(a.filter(Boolean))];
const max = 8;
// A short name such as Ann must not match the middle of “lantern banner”.
const namePattern = word => {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return (/^[a-z0-9]/i.test(word) ? '\\b' : '') + escaped + (/[a-z0-9]$/i.test(word) ? '\\b' : '');
};
// Only accept unambiguous facial features in close-ups. Leave the full profile unchanged.
const mouthTraits = /[嘴薄厚红朱粉樱上下双]唇|(?:^|[\s:：、的])唇(?:色|形|型|线|峰|角|部|红|薄|厚)/gu;
export function faceDetails(text) {
    return String(text || '').split(/[，。；,;\n]/).filter(part => {
        if (/身高|体重|身材|三围|腰围|\p{Script=Han}围\s*[:：\d]|\d+\s*(?:cm|kg|厘米|公斤)/iu.test(part)) return false;
        const rest = part.replace(mouthTraits, '');
        if (rest.includes('唇')) return false;
        return rest !== part || /发色|发型|头发|[黑白金银棕长短红蓝]发|眼|眸|瞳|脸|面容|五官|眉|肤色|发饰|发簪|hair|eyes|face/i.test(part);
    }).join(tr('，')).slice(0,300);
}
const userId = '@user';

// One local model of the participants backs the UI, AI request and final prompt.
// Candidate names stay on-device. Only the chosen people's data is serialized.
export function personPicker(el, draft, lore, ctx, direction, intent, changed, selected) {
    const host = el('cast'),
        note = el('notes');
    const catalog = new Map(lore?.getCast?.() || []);
    const card = clean(draft.name),
        user = clean(draft.userName) || tr('用户');
    if (card && !catalog.size) catalog.set(card, []);
    const names = [...catalog.keys()].filter((n) => n !== userId && n !== '@custom');
    const aliases = new Map();
    for (const [name, others] of catalog)
        for (const token of [name, ...others]) {
            const id = key(token);
            aliases.set(id, aliases.has(id) && aliases.get(id) !== name ? '' : name);
        }
    for (const n of names) aliases.set(key(n), n);
    const primary =
        names.find((n) => key(n) === key(card)) ||
        names.find((n) => n.length >= 2 && card.includes(n)) ||
        names.find((n) => catalog.get(n).some((a) => a.length >= 2 && card.includes(a) && aliases.get(key(a)) === n));
    const first = primary || lore?.getPortrait?.()?.name || names[0] || card;
    // Never silently promote the first NPC of a multi-character book to the card lead.
    const inFrame = names.filter(n => n !== user && [n,...catalog.get(n)].some(a=>a.length >= 2 && draft.focus?.includes(a) && aliases.get(key(a))===n));
    const portraitLead = primary || (inFrame.length === 1 ? inFrame[0] : '');
    function defaultPerson() {
        if (intent.kind === 'keep' && list.length === 1) return list[0].user ? userId : clean(list[0].name);
        if (intent.kind !== 'portrait') return '';
        if (draft.mode === 'USER') return userId;
        return ['CHARACTER','FACE'].includes(draft.mode) ? portraitLead : '';
    }
    const saved = draft.recipe?.cast;
    const list = Array.isArray(saved?.members) ? saved.members.slice(0, max) : [];
    const makeRow = (id, prev) => ({id, face:prev?.face !== false, figure:prev?.figure !== false, ref:0});
    const chosen = list.map(p=>makeRow(p.user ? userId : clean(p.name),p)).filter(r=>r.id);
    if (!chosen.length && draft.recipe?.person) chosen.push(makeRow(clean(draft.recipe.person)));
    const mode = el('cast-subject');
    mode.value = direction.subject==='empty' ? 'empty' : direction.subject==='auto' && !(draft.recipe?.person && !saved) ? 'auto' : 'manual';
    if (mode.value==='manual' && !chosen.length) {
        if (direction.subject==='user') chosen.push(makeRow(userId));
        else if (direction.subject==='character' && first) chosen.push(makeRow(first));
    }
    let state = [], ids = [],
        inferred = '',
        problem,
        lastKey,
        refKind = 'none',
        files = [],
        eye = Number.isInteger(saved?.eye) ? saved.eye : -1;
    const memo = new Map();
    let eyeId = list[eye]?.user ? userId : list[eye]?.name, localLabel = '';
    const candidates = new Map();
    const autoRows = new Map();
    const describe = (id) => (id === userId ? tr('我（{0}）', user) : id);
    const canonical = (text) => aliases.get(key(text)) || clean(text);
    const title = (i) => tr('人物{0}', i + 1);
    const origin = el('basis'),
        custom = el('basis-text'),
        exact = el('exact');
    for (const [id, text] of Object.entries(sources)) origin.add(new Option(text, id));
    origin.value = Object.hasOwn(sources, saved?.basis) ? saved.basis : 'auto';
    custom.value = typeof saved?.custom === 'string' ? saved.custom.slice(0, 600) : '';
    exact.checked = saved?.exact !== false;
    const old = draft.mode === 'REPEAT';
    const history = el('history');
    if (old) {
        history.hidden = false;
        history.textContent =
            draft.previousRecipe?.version === 2
                ? tr('已载入原图方案。')
                : tr('旧图 · 已保留原提示词，请核对人物和参考图。');
        if (draft.previousRecipe?.source === 'manual' || draft.previousRecipe?.source === 'image')
            history.textContent += tr(' 旧参考图未自动恢复。');
        if (draft.editImage) history.textContent=tr('原图会保留，修改结果另存为新图。');
    }
    if (saved?.externalEye) eyeId = null;
    const sceneKind = () => (intent.kind === 'keep' ? draft.previousRecipe?.intent || 'keep' : intent.kind);
    const free = () => intent.kind === 'custom';
    const basis = () => free() ? 'free' :
        origin.value !== 'auto' ? origin.value : sceneKind() === 'portrait' ? 'card' : sceneKind() === 'keep' && !ids.length ? 'keep' : 'story';
    const self = ctx.powerUserSettings?.persona_description || '';
    function dataFor(id) {
        if (!memo.has(id)) {
            let data;
            if (id === userId) {
                const figure = describeFigure(figureFromText(self));
                const features = draft.mode === 'USER' ? draft.profile : String(self)
                    .split(/\n/)
                    .filter(
                        (s) =>
                            /外貌|发色|发型|面容|眼睛|穿着|服装|衣着|瞳色|发型|appearance|outfit|hair|eyes/i.test(s) &&
                            !/[<>{}`]|https?:/i.test(s),
                    )
                    .join(tr('，'))
                    .slice(0, 240);
                data = { features, featureLabel: tr('用户身份'), figures: figure ? [{ name: user, text: figure, source: tr('用户身份') }] : [] };
                // A blank persona may have a matching player record in the card or current floor.
                if (draft.mode === 'USER' && !features && lore?.forPerson) {
                    for (const key of unique([user,'玩家','用户','Player','User','player','user','{{user}}'])) {
                        if (key === card) continue;
                        const record = lore.forPerson(key);
                        const stable = record?.getOriginal?.();
                        const appearance = stable?.features || record?.actorLook;
                        const rows = stable?.figures?.length ? stable.figures : record?.figures;
                        if (!appearance && !rows?.length) continue;
                        data = {features:appearance,featureLabel:stable?.features ? stable.featureLabel : record.label,figures:rows || []};
                        break;
                    }
                }
            } else {
                try {
                    data = lore?.forPerson?.(id);
                } catch {
                    /* Bare name is valid. */
                }
            }
            memo.set(id, data || {});
        }
        const raw = memo.get(id);
        const boundOutfit = el('outfit').checked && state[ids.indexOf(id)]?.ref;
        const record = boundOutfit && raw.withoutOutfit ? raw.withoutOutfit() : raw;
        if (basis() !== 'card') return record;
        const stable = record.getOriginal?.() || record;
        if (id === userId) return direction.closeUp ? { ...stable, features:faceDetails(stable.features) } : stable;
        const profile = id === primary && ['CHARACTER','FACE'].includes(draft.mode) ? draft.profile : '';
        const face = faceDetails(profile);
        const features = direction.closeUp ? unique([stable.faceLook,face]).join(tr('，')) : stable.features || profile;
        return { ...stable, features, featureLabel: stable.features ? stable.featureLabel : profile ? tr('角色描述') : '' };
    }
    function merged() {
        if (!ids.length) return null;
        const parts = [],
            figures = [],
            labels = [],
            origins = [],
            dynamic = [];
        const mode = basis();
        for (const [i, id] of ids.entries()) {
            const x = dataFor(id),
                name = describe(id);
            const prefix = ids.length > 1 ? name + tr('：') : '';
            if (!['custom', 'ref', 'keep'].includes(mode)) {
                if (x.features) {
                    parts.push(prefix + x.features);
                    origins.push(x.featureLabel);
                }
                if (mode === 'story' && x.dynamic) {
                    const state =
                        x.environment && x.dynamic.startsWith(x.environment)
                            ? x.dynamic.slice(x.environment.length).replace(/^，/, '')
                            : x.dynamic;
                    if (state) dynamic.push(prefix + state);
                    labels.push(x.label);
                }
                if (ids.length === 1 || state[i].figure) for (const row of x.figures || []) figures.push({ ...row, name });
            }
        }
        const setting = intent.followsStory;
        const environment = setting ? lore?.environment : '';
        return {
            name: ids.map(describe).join(tr('、')),
            features: parts.join(tr('；')),
            figures,
            featureLabel: unique(origins).join(' · '),
            dynamic: unique([environment, ...dynamic]).join(tr('；')),
            environment,
            location: setting ? lore?.location : '',
            label: unique([environment && lore?.label, ...labels]).join(' · '),
        };
    }
    // Only strong, explicit count requests trigger a conflict. Merely mentioning a
    // name (including an offscreen participant) must not force a solo picture.
    function request(value = note.value) {
        if (free()) return null;
        const text = key(value);
        const solo = text.match(
            /(?:^|[\s，,。；;！!])(?:我想?|这次|请|画面中|画面里|画面|镜头里|图中|本次)*(?:只(?:想|需要|希望|要|允许)?(?:看见|看到|绘制|生成|描绘|保留|出现|画出|画|有|拍|看|要|让)|仅(?:绘制|生成|描绘|保留|出现|画出|画|有)|单独(?:绘制|生成|描绘|画)|指定(?:角色|人物|主角)|唯一(?:角色|人物|主角|主体))\s*[:：]?\s*(?:一张|角色|人物)?\s*[「“【\[]?([^，,。；;！!?？\n」”】\]]{1,80})/u,
        );
        const explicit = text.match(/(?:^|[.,;!]\s*)(?:please )?(?:(?:draw|show|include|depict|paint) only|only (?:draw|show|include|depict|paint)|solo (?:shot|portrait) of|only)\s+([^.!,;\n]{1,80})/i);
        const word = (solo || explicit)?.[1]?.trim() || '';
        const terms = [...aliases.keys()].sort((a, b) => b.length - a.length);
        const token = terms.find((t) => word.startsWith(t) && (!explicit || !/[a-z]/i.test(word[t.length] || '')));
        const both =
            /(?:双人互动|两人同框|二人同框|双人图|画两个人|\b(?:two[- ]person (?:shot|portrait)|both characters|two people together)\b)/.test(text) ||
            (token && /^(?:和|与|及|跟|、|还有|以及|and\b|&)/.test(word.slice(token.length).trim()));
        if (/\b(?:no (?:people|characters|humans)|(?:background|scenery|landscape) only|empty landscape)\b|纯环境|不画人物|不要出现人物|空镜头|只画(?:风景|环境|背景|景物)/.test(text)) return { mode: 'empty' };
        if (both) return { mode: 'pair' };
        if (/多人同框|至少三人|多人场景|\bgroup (?:portrait|shot)\b/.test(text)) return { mode: 'group' };
        if (token && aliases.get(token)) return { mode: 'character', name: aliases.get(token) };
        if (/^(?:me\b|myself\b|我自己|本人|我(?:一人|自己|$))/.test(word)) return { mode: 'user', name: userId };
        if (!/不想|不要|排除|不画|\b(?:no|not|avoid|exclude|without|don't)\b/.test(text)) {
            const match = terms.find(
                (t) =>
                    text.includes(t) &&
                    /^(?:\s+alone\b|\s+only\b|(?:本人|的)?(?:单人(?:图|照|像|出镜)|独照|一个人(?:入镜|出镜)|一人(?:入镜|出镜)))/.test(text.split(t)[1] || ''),
            );
            if (match) return { mode: 'character', name: aliases.get(match) };
        }
        const unknown = word.replace(/(?:一人|本人|的单人图|一个人|出镜|入镜|站在.*|穿着.*|身穿.*|坐在.*)$/u, '').trim();
        if (
            solo &&
            /(?:只画|单独画|只让|仅画|只绘制|指定人物|指定角色)/.test(solo[0]) &&
            /^(?:[\p{Script=Han}]{2,5}|[a-z][a-z .'-]{1,25})$/u.test(unknown) &&
            !/夜景|背景|天空|月亮|建筑|风景|环境|场景|背影|正面|侧面|半身|全身|特写|面部|眼睛|手部|人物|角色|一个人|单人|两人|双人|多人|画面|衣服|动作|表情|光线|房间|落日|花朵/.test(
                unknown,
            )
        )
            return { mode: 'character', name: unknown };
        if (/^(?:一个人|一人|单人|一个角色)/.test(word) || /(?:^|[，,。；;\s])单人(?:图|出镜|照)/.test(text)) return { mode: 'character' };
        return null;
    }
    const conflictBox = el('conflict');
    function conflict(req) {
        const s = direction.subject;
        if (!req || s === 'auto') return false;
        if (req.mode === s && (!req.name || ids[0] === req.name)) return false;
        if (s === 'user' && req.mode === 'character' && !req.name) return false;
        if (s === 'character' && ids[0] === userId && req.mode === 'user') return false;
        return true;
    }
    const thisPortrait = () => mode.value === 'auto' && intent.kind === 'portrait' && ['CHARACTER','FACE'].includes(draft.mode) && !['pair','group','empty'].includes(request()?.mode);
    function populate() {
        const s = direction.subject,
            req = request();
        const manual = !free() && mode.value === 'manual';
        inferred = mode.value==='auto' && !['empty','pair','group'].includes(req?.mode) ? req?.name || defaultPerson() : '';
        if (inferred && !autoRows.has(inferred)) autoRows.set(inferred,makeRow(inferred));
        state = manual ? chosen : inferred ? [autoRows.get(inferred)] : [];
        const before = ids;
        ids = state.map(r=>r.id);
        if (before.join('\n') !== ids.join('\n') && ['cover','portrait'].includes(refKind) && ids.includes(primary) && !state.some(r=>r.ref)) state[ids.indexOf(primary)].ref=1;
        problem = (!manual || ids.length) && conflict(req) ? req : null;
        conflictBox.hidden = !problem;
        if (problem) {
            const requested = problem.name
                ? tr('只画{0}', describe(problem.name))
                : { empty: tr('纯环境'), pair: tr('双人互动'), group: tr('多人场景'), character: tr('单人'), user: tr('用户单人') }[problem.mode];
            el('conflict-info').textContent = tr('画面要求中的「{0}」与已选人物不一致。', requested);
            el('follow-note').textContent = tr('按要求识别');
            el('keep-cast').textContent = tr('保留{0}', el('subject').selectedOptions[0].textContent);
        }
        const isEmpty = s === 'empty' || (s === 'auto' && (draft.mode === 'BACKGROUND' || req?.mode === 'empty'));
        el('cast-controls').hidden = isEmpty;
        el('manual').hidden = !manual;
        el('cast-summary').textContent = manual ? (ids.length ? tr('{0} 人 · {1}', ids.length, ids.map(describe).join(tr('、'))) : '') : inferred ? tr('单人：{0}', describe(inferred)) : thisPortrait() ? tr('未识别唯一主角，可手动指定，或由 AI 设计一位。') : '';
        for (const [id,box] of candidates) box.checked = ids.includes(id);
        custom.hidden = origin.value !== 'custom';
        el('identity').hidden = free() || isEmpty;
        el('plan-area').hidden = free();
        el('exact').closest('label').hidden = !manual;
    }
    function render() {
        host.replaceChildren();
        const options = files.map((file, i) => tr('图{0} · {1}', i + 1, file.name.slice(0, 22)));
        if (localLabel) options.push(tr('图{0} · {1}', options.length + 1, localLabel));
        for (const [i, id] of ids.entries()) {
            const row = state[i];
            const box = document.createElement('div');
            box.className = 'sr-member';
            box.innerHTML = `<div class="sr-bind"><span></span><select class="sr-binding" aria-label="${title(i)}${tr('参考图')}"></select><button type="button" class="sr-library-member">${tr('图库')}</button><button type="button" class="sr-upload">${tr('上传')}</button></div><details class="sr-person-locks"><summary>${tr('形象设置')}</summary><label><input type="checkbox" class="sr-member-face">${tr('锁定面容')}</label><label><input type="checkbox" class="sr-member-figure">${tr('锁定身材')}</label></details><small></small>`;
            box.querySelector('span').textContent=describe(id);
            box.hidden=mode.value==='auto' && !files.length;
            host.append(box);
            const at = (selector) => box.querySelector(selector);
            const binding = at('.sr-binding');
            binding.add(new Option(tr('不绑定'), '0'));
            binding.hidden = !options.length;
            options.forEach((x, j) => binding.add(new Option(x, String(j + 1))));
            binding.value = String(row.ref);
            binding.onchange = () => {
                row.ref = Number(binding.value);
                updateBindings();
                changed(false);
            };
            const assign = item => {
                if (!item || !draft.valid() || !host.isConnected || !box.isConnected) return;
                const next = [...files];
                const index = row.ref && row.ref <= files.length ? row.ref - 1 : next.length;
                if (item.reference && next.some((x,j)=>j !== index && x.reference?.path === item.reference.path)) {
                    el('status').textContent = tr('这张图已在参考图中，请直接选择对应图号。');
                    return;
                }
                next[index] = item;
                const before = state.map(r => r.ref <= files.length ? r.ref : 0);
                if (!setManualRefs(next)) return;
                selected();
                state.forEach((r, j) => (r.ref = before[j]));
                row.ref = index + 1;
                render();
                changed(false);
            };
            at('.sr-library-member').onclick = async event => {
                if (event.isTrusted) assign((await chooseGallery({ draft, single:true }))?.[0]);
            };
            at('.sr-upload').onclick = (e) => {
                if (!e.isTrusted) return;
                const file = document.createElement('input');
                file.type = 'file';
                file.accept = 'image/png,image/jpeg,image/webp';
                file.onchange = () => assign(file.files?.[0]);
                file.click();
            };
            for (const prop of ['face', 'figure']) {
                const cb = at('.sr-member-' + prop);
                cb.checked = row[prop];
                cb.onchange = () => {
                    row[prop] = cb.checked;
                    changed(true);
                };
            }
            at('.sr-person-locks').hidden = ids.length < 2;
        }
        updateBindings();
    }
    function updateBindings() {
        const viewer = el('eye');
        viewer.replaceChildren(new Option(tr('镜头外的观察者'), '-1'));
        ids.forEach((id, i) => viewer.add(new Option(describe(id) || title(i), String(i))));
        eye = eyeId === null ? -1 : ids.includes(eyeId) ? ids.indexOf(eyeId) : ids.indexOf(userId);
        viewer.value = String(eye);
        viewer.closest('label').hidden = !direction.first || ids.length < 2;
        for (const [i, box] of [...host.children].entries()) {
            const r = state[i],
                id = ids[i];
            box.querySelector('.sr-member-figure').closest('label').hidden = direction.closeUp;
            box.querySelector('.sr-member-face').disabled = !r.ref || (direction.first && i === eye);
            const x = dataFor(id);
            const info = [x.features && x.featureLabel, x.figures?.[0]?.source, basis() === 'story' && x.dynamic !== x.environment && x.label]
                .filter(Boolean)
                .flatMap((s) => s.split(' · '));
            box.querySelector('small').textContent = [
                direction.first && eye === i && tr('视点人物，不露脸'),
                r.ref && tr('参考图{0}', r.ref),
                !['ref', 'custom', 'keep'].includes(basis()) && unique(info).join(' · '),
            ]
                .filter(Boolean)
                .join(' · ');
        }
    }
    function refresh(redraw = true) {
        const previous = lastKey;
        populate();
        lastKey = JSON.stringify([ids, origin.value, direction.subject]);
        if (redraw || previous !== lastKey) render();
        else updateBindings();
        changed(previous !== lastKey);
    }
    function syncMode() {
        const n=chosen.length;
        const value = mode.value !== 'manual' ? mode.value : n>=3 ? 'group' : n===2 ? 'pair' : chosen[0]?.id===userId ? 'user' : 'character';
        direction.setSubject(value);
    }
    function candidate(id) {
        if (!id || candidates.has(id)) return;
        const label=document.createElement('label'), box=document.createElement('input');
        box.type='checkbox'; box.value=id;
        label.append(box,document.createTextNode(describe(id)));
        label.title=(catalog.get(id)||[]).join(' / ');
        el('roster').append(label);
        candidates.set(id,box);
        box.onchange=()=>{
            if (box.checked && chosen.length<max) chosen.push(makeRow(id));
            else if (!box.checked) chosen.splice(chosen.findIndex(r=>r.id===id),1);
            syncMode();
        };
    }
    for (const id of unique([first,userId,...chosen.map(r=>r.id),...names])) candidate(id);
    mode.onchange=syncMode;
    el('follow-note').onclick = () => {
        if (!problem) return;
        mode.value='auto';
        syncMode();
    };
    el('keep-cast').onclick = () => {
        // Resolve explicitly, never pass contradictory headcount instructions downstream.
        if (!problem) return;
        const oldNote = note.value;
        note.value = oldNote
            .split(/[，,。；;\n]+/)
            .filter((line) => !conflict(request(line)))
            .join(tr('，'));
        el('restore-note').hidden = false;
        el('restore-note').onclick = () => {
            note.value = oldNote;
            el('restore-note').hidden = true;
            refresh();
        };
        refresh();
    };
    el('add-member').onclick = () => {
        const field=el('new-name'), id=canonical(field.value);
        if (!id || chosen.length>=max) return;
        candidate(id);
        if (!chosen.some(r=>r.id===id)) chosen.push(makeRow(id));
        field.value='';
        syncMode();
        candidates.get(id).scrollIntoView({block:'nearest'});
    };
    exact.onchange = () => changed(false);
    origin.onchange = () => refresh();
    custom.oninput = () => changed(true);
    el('eye').onchange = () => {
        eyeId = ids[Number(el('eye').value)] ?? null;
        updateBindings();
        changed(false);
    };
    note.oninput = () => {
        el('restore-note').hidden = true;
        refresh(false);
    };
    if (mode.value==='manual') syncMode();
    populate();
    lastKey = JSON.stringify([ids, origin.value, direction.subject]);
    render();
    function participants() {
        return ids.map((id, i) => ({
            name: describe(id),
            user: id === userId,
            ref: state[i].ref,
            face: state[i].face,
            figure: state[i].figure,
            observer: direction.first && ids.length > 1 && i === eye,
        }));
    }
    function issue() {
        if (free()) return '';
        if (problem) return tr('请先解决出场人物冲突。');
        if (mode.value==='manual' && !ids.length) return tr('请勾选人物，或填写姓名后点「添加」。');
        if (ids.some((x) => !x)) return tr('请填写所有出场人物。');
        if (new Set(ids.map((id) => key(canonical(id)))).size !== ids.length) return tr('人物重复，请为每个位置选择不同人物。');
        const refs = participants()
            .map((x) => x.ref)
            .filter(Boolean);
        if (new Set(refs).size !== refs.length) return tr('同一参考图不能同时绑定两人，请调整对应关系。');
        if (direction.subject === 'empty' || (direction.subject === 'auto' && request()?.mode === 'empty')) return '';
        // Missing image references allow creative completion, never block a draft.
        if (basis() === 'custom' && !custom.value.trim()) return tr('请在更多设置中填写自定义形象，或改为智能匹配。');
        return '';
    }
    return {
        refresh,
        setRefs(mode, refs, appended = '') {
            const same = mode === refKind && files.length === refs.length && files.every((f, i) => f === refs[i]);
            refKind = mode;
            files = [...refs];
            const hadLocal = !!localLabel;
            localLabel = { image: draft.editImage ? tr('修改底图') : tr('所选插画'), portrait: tr('角色专属图'), cover: tr('卡面') }[appended || mode] || '';
            if (same && hadLocal && !localLabel) for (const row of [...chosen,...autoRows.values()]) if (row.ref > refs.length) row.ref = 0;
            if (!same) {
                for (const row of [...chosen,...autoRows.values()]) row.ref = 0;
                if (['cover', 'portrait'].includes(mode)) {
                    const i = ids.indexOf(primary);
                    if (i >= 0) state[i].ref = 1;
                }
                if (ids.length === 1 && ['manual', 'image'].includes(mode) && !draft.editImage && refs.length <= 1) state[0].ref = 1;
            }
            render();
        },
        updateBindings,
        get unnamedPortrait() { return !ids.length && thisPortrait(); },
        get editingBase() {
            return Boolean(draft.editImage);
        },
        get autoEmpty() {
            return direction.subject === 'auto' && request()?.mode === 'empty';
        },
        get name() {
            return ids.length === 1 ? describe(ids[0]) : '';
        },
        get data() {
            return merged();
        },
        get members() {
            return participants();
        },
        get names() {
            return ids.map(describe);
        },
        get multiple() {
            return ids.length > 1;
        },
        get omit() {
            return direction.subject === 'empty' || this.autoEmpty || (ids.length > 0 && (!primary || !ids.includes(primary)));
        },
        get valid() {
            return !issue();
        },
        get basis() {
            return basis();
        },
        get missingLook() {
            return participants().filter((p,i)=>{
                if (p.observer || p.ref || draft.editImage || this.custom) return false;
                const data = dataFor(ids[i]);
                return basis()==='ref' || !data.features && !data.hasLook;
            }).map(p=>p.name);
        },
        get custom() {
            return !free() && origin.value === 'custom' ? custom.value.trim().replace(/\s+/g, ' ') : '';
        },
        get exact() {
            return exact.checked || !!inferred;
        },
        get eye() {
            return direction.first && ids.length > 1 && eye >= 0 ? describe(ids[eye]) : '';
        },
        get basisLabel() {
            if (free()) return tr('本次画面要求');
            return sources[origin.value] + (origin.value === 'auto' ? ` → ${sources[basis()] || tr('原提示词')}` : '');
        },
        snapshot() {
            if (free()) return { basis:'auto', members:[] };
            return {
                basis: origin.value,
                custom: this.custom,
                exact: this.exact,
                eye,
                externalEye: eyeId === null,
                members: participants().map((p) => ({ ...p, name: p.user ? '' : p.name })),
            };
        },
        busy(busy) {
            for (const c of [...el('cast-box').querySelectorAll('button,input,select,textarea'),...el('identity').querySelectorAll('input,select,textarea')]) c.disabled = busy;
            for (const box of candidates.values()) box.disabled=busy || (!box.checked && chosen.length>=max);
            el('add-member').disabled=busy || chosen.length>=max;
            for (const c of conflictBox.querySelectorAll('button')) c.disabled = busy;
            el('restore-note').disabled = busy;
            if (!busy) {
                for (const [i, box] of [...host.children].entries()) {
                    box.querySelector('.sr-member-face').disabled = !state[i].ref || (direction.first && eye === i);
                }
            }
            el('cast-error').textContent = problem ? '' : issue();
        },
        // Only mask names for a direct image draft. The text model needs the
        // original names and sentences to resolve pronouns and interactions.
        directScene(text) {
            if (!this.exact || !ids.length || !text) return text;
            const allowed = unique(ids.flatMap(id => id === userId ? [user] : [id, ...(catalog.get(id) || [])]).map(key));
            const others = [...aliases].filter(([word, id]) => id && word.length >= 2 && !ids.includes(id) && !allowed.some(a => a.includes(word)))
                .map(([word]) => word).sort((a,b) => b.length - a.length);
            if (!others.length) return text;
            const pattern = others.map(namePattern).join('|');
            return text.replace(new RegExp(pattern, 'gi'), tr('画外人'));
        },
        otherPerson(text) {
            if (!ids.length || !this.exact) return '';
            let body = key(text);
            const allowed = ids.flatMap(id=>id===userId ? [user] : [id,...(catalog.get(id)||[])]).map(key).filter(Boolean);
            for (const word of allowed.sort((a,b)=>b.length-a.length)) body=body.replace(new RegExp(namePattern(word), 'gi'),' ');
            // Names in exclusions and POV labels aren't necessarily extra subjects.
            body=body.split(/[。，,；;！!？?\n]/).filter(x=>!/(?:不出现|不画|不入镜|画外|视角|视线中|不露脸|镜头外|不出镜|排除|\b(?:excluded?|off[- ]?(?:screen|camera)|without|out of frame|POV)\b)/i.test(x)).join(' ');
            return names.find(n=>!ids.includes(n) && !allowed.includes(key(n)) && n.length>=2 && !['用户','角色','本人','人物','主角','场景'].includes(n) && new RegExp(namePattern(key(n)), 'i').test(body)) || '';
        },
    };
}
