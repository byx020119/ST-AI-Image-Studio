import { tr, variants } from './i18n.js';
// Keep the user's wording distinct from the draft, lore and previous picture.
// Newlines separate constraints; a single line also preserves repeat-footer parsing.
export const cleanBrief = text => String(text || '').trim().replace(/\s*\n+\s*/g, tr('；')).replace(/\s+/g, ' ');
const lead = '本次画面要求（优先）：';
const change = '本次修改要求（优先，其余部分保留）：';

export function stripBrief(text, notes) {
    if (notes) for (const label of [lead, change].flatMap(variants)) {
        const prefix = label + cleanBrief(notes) + '\n';
        if (text.startsWith(prefix)) return text.slice(prefix.length).trimStart();
    }
    return text;
}

// Check wording only, not semantic equivalence. Do not guess which subject a
// clause belongs to, erase model prose, or ask the model for a second pass.
export function keepBrief(text, notes, edit) {
    const raw = cleanBrief(notes);
    if (!raw) return { text };
    const body = stripBrief(text, raw);
    const parts = raw.split(/[，,；;。！？\n]+/).map(s=>s.trim()).filter(Boolean);
    if (parts.length && parts.every(part=>body.includes(part))) return { text:body, covered:true };
    const pinned = tr(edit ? change : lead) + raw;
    return { text:pinned + '\n' + body, pinned };
}

// Interpret only unambiguous visual directions. Never mutate the saved art
// preference or the wand's preset: removing a note restores the original choice.
const shotWords = {
    face: /(?:面部|脸部|脸庞|人脸|头部|头肩|大头)(?:大|近景)?特写|特写(?:脸部|面部)|只(?:画|拍|看见|露出)(?:她的|他的)?(?:脸|头肩)/,
    half: /半身(?:照|像|图|构图|入镜|镜头|肖像|特写)|(?:只画|改为|改成|换成|拍|要|用|取)半身|^半身$|腰部以上|齐腰取景/,
    full: /全身(?:照|像|图|构图|入镜|镜头|肖像)|(?:只画|改为|改成|换成|拍|要|用|取|展示|看见|露出)全身|^全身$|从头到脚|头脚完整/,
    wide: /(?:^|镜头|切到|改为|改成|换成|采用|使用|拉到|用|要)(?:大)?远景(?:$|构图|镜头)|大远景/,
};
const styleWords = {
    ink:/水墨(?:画|风|丹青|插画)|^水墨$/, anime:/日系动漫|日漫风|二次元(?:画风|风格)?|动漫风/,
    cinema:/电影写实|写实(?:画风|风格|风)|照片级写实/, classic:/唯美国风|工笔画/,
    fantasy:/仙侠玄幻(?:风|插画)/, paint:/国漫厚涂/, hybrid:/半写实/,
    reference:/沿用参考图画风|参考图同款|与参考图画风一致/,
};
const englishWords = {
    face: /\b(?:close[- ]?up|headshot|head and shoulders)\b/i,
    half: /\b(?:half[- ]body|waist[- ]up|medium shot|from the waist up)\b/i,
    full: /\b(?:full[- ](?:length|body)|head[- ]to[- ]toe|from head to toe)\b/i,
    wide: /\b(?:wide|long|establishing) shot\b/i,
    ink: /\bink wash\b/i, anime: /\banime\b/i, cinema: /\b(?:photorealistic|cinematic realism|photo realism)\b/i,
    classic: /\bgongbi\b/i, fantasy: /\bxianxia\b/i, hybrid: /\bsemi[- ]realistic\b/i,
    reference: /\b(?:match|keep|use|same as) (?:the )?reference(?: image)?(?:'s)? style\b/i,
};
const negated = /\b(?:avoid|exclude|no|not|never|without|don't|remove|instead of)\b/i;
function pick(phrases, patterns) {
    const use = new Set(), exclude = new Set();
    for (const phrase of phrases) {
        const negative = negated.test(phrase) || /(?:不要|避免|禁止|排除|不用|不画|不拍|不使用|不采用|别用|取消|去掉|不是|不再|不想要)/.test(phrase);
        const part = phrase.replace(/^(?:不要|避免|禁止|排除|不用|不画|不拍|不使用|不采用|别用|取消|去掉|不是|不再|不想要)/,'');
        if (/(?:不改|不要改|别改|勿改|不要变|不换|不要换|(?:don't|do not|never) (?:change|replace|switch))/i.test(phrase)) continue;
        for (const [id,re] of Object.entries(patterns)) {
            if (id==='cinema' && part.includes('半写实')) continue;
            if (re.test(part) || englishWords[id]?.test(part)) (negative ? exclude : use).add(id);
        }
    }
    const choices = [...use].filter(k=>!exclude.has(k));
    return current => choices.length === 1 ? choices[0] : exclude.has(current) ? 'auto' : current;
}
export function briefDirection(text) {
    const phrases = text.split(/[，,。；;！!？?\n]|\.\s+|\s+(?=instead of\b)|\s+but\s+/i).map(s=>{
        const phrase = s.trim();
        // “全身改为半身” specifies the destination only. Don't turn “不要改为…” into a positive request.
        if (negated.test(phrase)) return phrase;
        if (/^(?:switch|replace|change)\b/i.test(phrase)) return phrase.split(/\s+(?:to|with)\s+/i).at(-1);
        return /(?:不要|不能|别|不许|避免|禁止|不想)/.test(phrase) ? phrase : phrase.split(/改成|切换为|换成|改为/).at(-1).trim();
    }).filter(Boolean);
    const shot = pick(phrases, shotWords), style = pick(phrases, styleWords);
    // An explicit art style unknown to our dropdown must not get overridden
    // by "copy the reference style" (e.g. a pencil sketch or a cyanotype).
    const other = /\b(?:watercolou?r|oil painting|pencil sketch|pixel art|woodcut|cyberpunk|gouache|claymation|art style:|[a-z]+ style\b)/i.test(text) || /水彩画|水彩风|油画|素描|像素风|版画|黏土风|赛博朋克风|(?:画风|风格)(?:为|改成|换成|[：:])|不(?:要|用|再)(?:沿用|照搬|模仿)?参考图(?:的)?画风/.test(text);
    return { shot, style: value => style(value) === value && other && style('auto') === 'auto' ? 'auto' : style(value) };
}
