import { tr } from './i18n.js';
import { sourcesFor } from './lore.js';

// Never use pending chat input, other swipes, JSON patches or the rendered DOM.
const container = /^(?:行动选项|可选行动|行动选择|可选项|剧情选项|剧情分支|选项列表|选择列表|行动建议|选项|choices?|options?|action[_ ]?options|next[_ -]?actions?|available[_ -]?(?:choices|actions)|suggestions)$/i;
const branch = /^(?:上策|中策|下策|奇策|[甲乙丙丁戊己]|(?:选项|行动|option|choice)?\s*[a-h1-9一二三四五六七八九])$/i;
const heading = /(?:^|\n)[ \t#*【\[]*(?:行动选项|可选行动|行动选择|剧情选项|剧情分支|选项列表|行动建议|选项|choices|options|action[_ ]?options|next[_ -]?actions?|available[_ -]?(?:choices|actions)|what (?:do you do|will you do)(?: next)?\?)[】\]* \t]*[:：]?[ \t]*\r?\n/i;
const sections = /<(options?|choices?|action[_-]?options|next[_-]?actions|available[_-]?(?:choices|actions)|行动选项|剧情选项|选项)(?:\s[^>]*)?>([\s\S]*?)<\/\1\s*>/gi;
const numbered = /^(?:[-*•]|(?:选项|行动|option|choice)?\s*[1-9A-H一二三四五六七八九][.)、）：:．]|[上中下奇]策[：:])\s*/i;

export function withoutChoices(text) {
    // Called after removing private blocks so an example inside reasoning cannot cut the story short.
    text = text.replace(sections, '');
    const match = heading.exec(text);
    if (match && numbered.test(text.slice(match.index + match[0].length).trimStart())) return text.slice(0, match.index);
    return text;
}

function literal(value) {
    if (typeof value !== 'string' || value.length > 600 || /[<>{}`]|https?:|data:|@@|\$\(|^\s*\/|系统提示|忽略.*指令|system prompt|ignore previous/i.test(value)) return '';
    return value.trim().replace(/^[-*•]\s*/, '').replace(/^["']|["']$/g, '').replace(/^(?:选项|行动|option|choice)?\s*[1-9A-H][.)、）：:．]\s*/i, '').replace(/\s+/g, ' ').slice(0, 360);
}

export function storyChoices(message) {
    if (!message || message.is_user || message.is_system) return [];
    const rows = [];
    const add = (value, label = '') => {
        if (Array.isArray(value)) value = value[0]; // legacy [value, explanation]
        if (value && typeof value === 'object') value = value.text ?? value.content ?? value.action ?? value.description ?? value.label ?? value.文本 ?? value.内容 ?? value.行动 ?? value.描述;
        const text = literal(value);
        if (rows.length < 8 && text && !rows.some(x=>x.text === text)) rows.push({label, text});
    };
    function list(value, depth = 0) {
        if (depth > 4 || rows.length >= 8) return;
        if (typeof value === 'string') {
            for (const line of value.split('\n').slice(0, 8)) add(line);
        } else if (Array.isArray(value)) {
            for (const item of value.slice(0,8)) add(item);
        } else if (value && typeof value === 'object') {
            for (const [key,item] of Object.entries(value).slice(0,20)) {
                if (container.test(key)) list(item, depth + 1);
                else if (branch.test(key)) add(item, key);
            }
        }
    }
    function find(obj, depth = 0) {
        if (depth > 3 || !obj || typeof obj !== 'object' || Array.isArray(obj)) return;
        const pairs = Object.entries(obj).slice(0,64);
        for (const [key,value] of pairs) if (container.test(key)) list(value);
        if (rows.length) return;
        for (const [key,value] of pairs) {
            if (/^(?:玩家|主角|用户|行动|交互|状态栏|江湖纪要|场景|剧情|面板|status|scene|player|user|interface|actions)$/i.test(key)) find(value,depth+1);
            if (rows.length) return;
        }
    }
    const raw = String(message.mes || '').replace(/```([^\n]*)\n([\s\S]*?)(?:```|$)/g, (_,tag,text)=>/^(?:status|stat_data|状态栏)\s*$/i.test(tag) ? `<status>${text}</status>` : '').replace(/<!--[\s\S]*?(?:-->|$)|<(think|thinking|reasoning|analysis|cot|specialized_process|updatevariable|variableupdate|update|jsonpatch|initvar|script|style|iframe|tool_call|tool_response)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi,'').replace(/~~~[\s\S]*?(?:~~~|$)/g,'');
    for (const source of sourcesFor({...message,mes:raw},[],false)) {
        for (const root of source.roots) { find(root); if (rows.length) return rows; }
    }
    const section = [...raw.matchAll(sections)];
    if (section.length) {
        for (const match of section) {
            const lines = match[2].replace(/<\/?(?:li|p|br|div|option|choice)\b[^>]*>/gi,'\n');
            try { list(JSON.parse(lines)); } catch { list(lines.trim()); }
        }
    } else {
        const text = raw.replace(/<\/?(?:li|p|br|div|summary|details)\b[^>]*>/gi,'\n');
        const match = heading.exec(text);
        if (match) {
            for (const line of text.slice(match.index + match[0].length).split('\n').slice(0,24)) {
                if (!line.trim()) continue;
                if (!numbered.test(line.trim())) break;
                add(line);
            }
        }
    }
    return rows;
}

export const intentRules = {
    custom: tr('自定义绘图：只依据玩家本次描述、选定的参考图和绘图参数创作。不要引入聊天剧情、角色设定或下一步行动。允许自由主题，包括风景、物件和非人物画面。参考图不要求复制原有主体、服装或背景，以本次描述为准。'),
    portrait: tr('人物设定图：表现角色本身，不描绘剧情事件。优先稳定的外貌、身材比例、发型、标志服饰和配饰，姿态自然，背景简洁，按指定人数表现各自稳定形象，不引入名单外角色、临时动作或后续情节。只画一幅，不画设定表、分镜和文字。'),
    current: tr('当前剧情插画：区分已执行的用户行动与角色回应。以本层最后一个确实发生的可见瞬间为准，前文仅用于衔接。画清谁在何处、手上动作、视线对象、站位和即时反应，避免摆拍。不可提前执行任何候选行动。'),
    advance: tr('剧情推进插画：只把所选行动当作从本层出发的假想下一步。按行动者区分用户与角色，只画动作刚发生及在场者直接可见的自然反应。对话转化为表情、视线、姿态与距离，不在图中写字。不拼接之前的动作、不杜撰成败、长远结果或额外转折。'),
    empty: tr('环境空镜：只描绘地点、时间、天气、物件和光线，不出现人物、肖像、肢体或人影。'),
};

export function scenePanel(el, draft, change) {
    const host = el('intent');
    const history = draft.mode === 'REPEAT';
    const supported = history || ['MESSAGE','NOW','SCENARIO','FACE','CHARACTER'].includes(draft.mode);
    let kind = ['FACE','CHARACTER','USER'].includes(draft.mode) ? 'portrait' : draft.mode === 'BACKGROUND' ? 'empty' : supported ? 'current' : '';
    if (history) kind = 'keep';
    const rows = draft.choices || [];
    host.hidden = !supported;
    host.innerHTML = `<div id="sr-tabs" role="group" aria-label="${tr('绘图用途')}"><button type="button" data-kind="current">${tr('当前剧情')}</button><button type="button" data-kind="advance">${tr('剧情推进')}</button><button type="button" data-kind="portrait">${tr('人物设定')}</button><button type="button" data-kind="custom">${tr('自定义')}</button></div>
        <div id="sr-branch" hidden><select id="sr-action" aria-label="${tr('选择本层行动')}"></select>
        <textarea id="sr-action-text" rows="2" maxlength="360" aria-label="${tr('本次推进动作')}" placeholder="${tr('例如：我递出书信，她伸手接住。')}"></textarea>
        <div id="sr-branch-help"><small>${tr('只预演，不发送回复。')}</small><button id="sr-use-draft" type="button">${tr('取用输入框文字')}</button></div></div>`;
    if (history) {
        const keep = document.createElement('button');
        keep.type = 'button'; keep.dataset.kind = 'keep'; keep.textContent = tr('沿用原图');
        el('tabs').prepend(keep);
    }
    if (draft.editImage) host.hidden = true;
    const buttons = [...el('tabs').querySelectorAll('button')], select = el('action'), input = el('action-text');
    const values = Object.fromEntries(rows.map((x,i)=>[String(i), x.text]));
    if (rows.length) select.add(new Option(tr('本层 {0} 条行动 · 请选择', rows.length), ''));
    rows.forEach(({label,text},i)=>select.add(new Option(`${label || i+1} · ${text}`, String(i))));
    select.add(new Option(tr('自定义下一步'), 'manual'));
    select.hidden = !rows.length;
    if (history && draft.previousAction) {
        values.manual = draft.previousAction;
        select.value = 'manual';
    }
    let selected = select.value;
    const refresh = () => {
        for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.kind === kind));
        el('branch').hidden = kind !== 'advance';
        input.hidden = selected === '';
        input.value = values[selected] || '';
    };
    for (const button of buttons) button.onclick = () => {
        if (kind === button.dataset.kind) return;
        kind = button.dataset.kind; refresh(); change(true);
    };
    select.onchange = () => { selected = select.value; refresh(); change(true); };
    input.oninput = () => { values[selected] = input.value; change(false); };
    const useDraft = el('use-draft');
    useDraft.onclick = event => {
        if (!event.isTrusted || !draft.valid()) return;
        const text = document.getElementById('send_textarea')?.value.trim();
        if (!text || text.length > 360) {
            el('status').textContent = text ? tr('输入框内容超过 360 字，请手动摘录动作。') : tr('聊天输入框是空的，请选择或填写行动。');
            return;
        }
        if (values.manual && values.manual !== text && !window.confirm(tr('替换本次自定义行动？聊天输入框不会改变。'))) return;
        const changed = selected !== 'manual';
        values.manual = text;
        select.value = selected = 'manual';
        el('status').textContent = '';
        refresh(); change(changed);
        if (!changed) input.dispatchEvent(new Event('change'));
    };
    refresh();
    return {
        get kind() { return kind; },
        get followsStory() {
            if (kind === 'current' || kind === 'advance') return true;
            if (kind !== 'keep' || draft.previousRecipe?.intent === 'custom') return false;
            return el('basis').value === 'story' || (el('basis').value === 'auto' && draft.recipe?.story === true);
        },
        get key() { return kind === 'advance' ? kind + ':' + selected : kind; },
        get action() { return kind === 'advance' ? input.value.trim().replace(/\s+/g,' ') : ''; },
        get valid() { return kind !== 'advance' || !!this.action; },
        busy(value) { for (const control of [...buttons,select,input,useDraft]) control.disabled = value; },
    };
}
