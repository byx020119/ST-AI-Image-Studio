import { english, tr } from './i18n.js';
// Body facts are isolated from the rest of the profile. Never serialize a whole
// record (it may contain private notes, unrelated characters or instructions).
const fields = {
    身高: ['身高','height','height_cm','stature'],
    体重: ['体重','weight','weight_kg'],
    体型: ['体型','体形','体格','身材','身段','身形','体态','身姿','体貌','身材特征','体型特征','身材描述','身材特点','轮廓','体型描述','physique','body_shape','body_type','body_build','build','figure','bodyshape','bodytype','frame'],
    比例: ['身材比例','身形比例','头身比','身体比例','体型比例','比例','proportions','body_proportions','body_ratio'],
    肩宽: ['肩宽','肩型','肩部','shoulder_width','shoulders'],
    腰围: ['腰围','waist','waist_size'],
    腿长: ['腿长','腿部比例','leg_length'],
    三围: ['三围','measurements','body_measurements'],
};
const containers = new Set(['样貌与服饰','外貌与气质','样貌细节','容貌细节','基本信息','基础信息','基础身份','形象','外形','外观','外表','外貌','外貌与体态','外貌与身材','外貌特征','外观特征','样貌特征','外形特征','身体特征','身材数据','身体数据','身材与肌肉','身材与皮肤','人物设定','角色档案','人物档案','外貌描写','基本资料','体态特征','appearance','appearance_and_demeanor','appearance_and_demeanour','physical_description','physical_appearance','body','physical','physical_traits','basic_info','sfw_profile','character']);
const labels = new Map(Object.entries(fields).flatMap(([label,keys]) => keys.map(key => [key,label])));
export const figureLabels = [...labels.keys()];
// Keep each person's entry bounded without rewriting the author's description.
export const buildLimit = 480;
export const figureLimit = 800;
const metric = /^(?:约|大约|about\s*)?\s*\d{1,3}(?:\.\d+)?(?:\s*[-~至–]\s*\d{1,3}(?:\.\d+)?)?\s*(?:厘米|公分|米|公斤|千克|斤|cm|kg|m|lbs?|ft|in|尺|寸)?/i;
const unsafe = /[<>{}`]|https?:|@@|\$\(|指令|系统提示|忽略|提示词|system prompt|ignore (?:all |any )?(?:previous|prior)|(?:^|\s)(?:system|assistant|instructions?)\s*[:：]|unknown|未设定|不详|未知|^(?:无|none|null|undefined|n\/a|not set|[-—]+)$/i;
function clean(label, raw, key) {
    if (Array.isArray(raw)) raw = label === '三围' && raw.length === 3 ? raw.join('/') : raw[0];
    if (typeof raw !== 'string' && !Number.isFinite(raw)) return '';
    const text = String(raw).trim().replace(/^["'“]|[”"']$/g,'').replace(/\s+/g,' ');
    if (['身高','体重'].includes(label)) {
        const imperial = label === '身高' && text.match(/^\d\s*(?:ft|['′])\s*\d{1,2}\s*(?:in(?:ches)?|["″])?/i);
        const number = (imperial || text.match(metric))?.[0]?.trim();
        if (number) return number + (/^\d+(\.\d+)?$/.test(number) ? ({height_cm:'cm',weight_kg:'kg'})[key] || '' : '');
    }
    if (label === '三围') return text.match(/^(?:[BWH]\s*)?\d{2,3}(?:\.\d+)?(?:cm)?(?:\([A-Za-z]{1,3}\))?(?:\s*[/,，、\-– ]\s*(?:[BWH]\s*)?\d{2,3}(?:\.\d+)?(?:cm)?){2}/i)?.[0] || '';
    if (!text || unsafe.test(text)) return '';
    if (label === '体型') return text.slice(0, buildLimit);
    return text.split(/[。；;]/)[0].trim().slice(0, 96);
}
export function figureFields(record) {
    const values = {};
    let budget = 80;
    const visit = (value,depth=0) => {
        if (depth>5 || --budget<0 || !value || typeof value !== 'object') return;
        if (Array.isArray(value)) { for (const row of value.slice(0,12)) visit(row,depth+1); return; }
        for (const [rawKey,val] of Object.entries(value).slice(0,64)) {
            const key = rawKey.toLowerCase().replace(/\s+/g,'_');
            const label = labels.get(key);
            if (label && !values[label]) {
                const text = clean(label,val,key);
                if (text) values[label] = text;
            }
            if (containers.has(key) || label) visit(val,depth+1);
        }
    };
    visit(record);
    return values;
}

// Plain character descriptions also use inline labels, e.g. 身高170cm，体型：清瘦.
// For free text, stop at another labeled field or line. Do not absorb unrelated notes into a build.
const inline = new RegExp('(?:^|[\\n\\s，,；;。|、【(（])(?:[-*][ \\t]*)?(' + figureLabels.join('|') + ')[ \\t]*(?:[:：=][ \\t]*|(?=\\d))([^\\r\\n|】]+)', 'giu');
export function figureFromText(source) {
    if (typeof source !== 'string') return {};
    const text = source.slice(0,12000).replace(/```[\s\S]*?(?:```|$)|<(script|style|think|system|updatevariable)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi,'').replace(/\*\*/g,'');
    const fields = {};
    const lines = text.replace(/[,，、;；。](?=[ \t]*(?:[\p{L}_]{1,24}(?:[ -][a-z]+){0,2}[ \t]*[:：=]|(?:身高|体重)\s*\d))/giu,'\n')
        .replace(/。|\.[ \t]+/g, '\n');
    for (const m of lines.matchAll(inline)) {
        const key=m[1].toLowerCase();
        if (!Object.hasOwn(fields,key)) fields[key]=m[2];
    }
    const values = figureFields(fields);
    // Limit prose matching to visual descriptors, not arbitrary text following them.
    const intro = lines.split(/(?:人际关系|人物关系|背景经历|人物经历|personality|relationships|nsfw)\s*[:：]/i)[0].slice(0,2600);
    for (const m of intro.matchAll(/(身高|体重)(?:是|为|约为|大约|约|有)?\s*(\d{1,3}(?:\.\d+)?\s*(?:厘米|公分|米|千克|公斤|斤|cm|kg|m))/gi)) {
        if (!values[m[1]]) values[m[1]] = m[2];
    }
    const height = intro.match(/\b(\d{2,3}(?:\.\d+)?\s*cm|[12]\.\d{1,2}\s*m)\s+tall\b/i);
    const build = intro.match(/\b(athletic|slender|lean|muscular|stocky|petite|lanky|broad[- ]shouldered) (?:build|frame|physique)\b/i);
    if (!values.身高 && height) values.身高 = height[1];
    if (!values.体型 && build) values.体型 = build[1];
    const shapes = intro.match(/(?:体型|身形|身材|体格|身段)(?:较为|偏|是|为|很|略显)?\s*((?:高挑|修长|清瘦|健壮|匀称|苗条|纤细|纤瘦|纤长|壮实|魁梧|结实|丰腴|单薄|挺拔|娇小|瘦削|壮硕|丰满|精瘦|微胖|中等|瘦高|宽厚|敦实|矫健|健美|肩宽|玲珑|圆润|健硕|高大|纤巧){1,4})/u);
    if (!values.体型 && shapes) {
        const start = shapes.index + shapes[0].length - shapes[1].length;
        const shape = clean('体型', intro.slice(start).split(/[；;\n|】]/)[0]);
        if (shape) values.体型 = shape;
    }
    return values;
}
export function describeFigure(values) {
    return Object.keys(fields).filter(k=>values[k]).map(k=>english ? `${tr(k)}: ${values[k]}` : `${k}${values[k]}`).join(tr('，')).slice(0,figureLimit);
}
