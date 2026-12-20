import { tr } from './i18n.js';
import { yaml } from '/lib.js';
import { world_info } from '/scripts/world-info.js';
import { buildLimit, describeFigure, figureFields, figureFromText, figureLabels } from './body-details.js';

// Read only the selected floor and its own books. No macros, prompt activation,
// script execution, previous-swipe lookup or writes to the character/chat.
const object = x => !!x && typeof x === 'object' && !Array.isArray(x);
const records = book => Object.values(book?.entries || {});
const usable = item => item && !item.disable && item.enabled !== false && typeof item.content === 'string';
const keys = {
    place: ['当前地点','所在地点','所在地','地点','地利','位置','场所','当前场景','location','current_location','place','setting'],
    time: ['当前时间','日期和时间','日期时间','时间','时辰','天时','时间段','time','datetime','current_time'],
    weather: ['天气','当前天气','气候','weather'],
    name: ['姓名','角色名','名字','名号','名称','name','character_name'],
    outfit: ['当前服饰','当前服装','穿搭','服饰','服装','穿着','衣着','衣饰','装束','着装','穿衣风格','outfit','attire','clothing','clothes','clothing_style','current_outfit','current_clothing','wardrobe'],
    hair: ['发型','发髻','发色','头发','hair','hair_style','hair_color','hair_colour','hairstyle'],
    face: ['面目','面容','五官','脸型','容貌','长相','脸','脸部','面部特征','face','face_shape','features','facial_features'],
    eyes: ['眼睛','瞳色','眸色','eyes','eye_color','eye_colour'],
    expression: ['神态','表情','神情','expression'],
    pose: ['当前姿态','姿势','姿态','动作','行动','pose','action','current_action','posture'],
    injury: ['伤势','伤情','injury'],
};
const appearanceKeys = ['外观','外貌','外表','相貌','外貌特征','外观特征','appearance','looks','physical_appearance','physical_description','physical_traits'];
const namedContainers = ['用户列表','诸人情状','人物列表','角色列表','人物','角色','角色状态','人物状态','在场人物','characters','actors','people','cast','present_characters','character_states','npcs'];
const worldContainers = ['世界','场景','环境','环境信息','世界状态','场景信息','world','scene','environment','global'];
const wrapperNames = ['状态栏','江湖纪要','状态','信息','status','status_bar','state','stat_data','data'];
const scalar = (value, max = 90) => {
    // Older MVU versions wrap a value as [value, explanation].
    if (Array.isArray(value) && value.length <= 2) value = value[0];
    if (typeof value !== 'string' || /[<>{}`]|https?:|@@|\$\(|系统提示|忽略.*指令|system prompt|ignore previous/i.test(value)) return '';
    return value.replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u,'').replace(/\s+/g, ' ').trim().slice(0, max);
};
// Resolve schema labels such as Hair Color, hairColor and hair_color without renaming characters.
const schemaKey = k => k.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase().replace(/[ -]+/g,'_');
function field(obj, names) {
    if (!object(obj)) return;
    for (const k of names) if (Object.hasOwn(obj,k) && obj[k] != null) return obj[k];
    for (const k of Object.keys(obj).slice(0,64)) if (names.includes(schemaKey(k)) && obj[k] != null) return obj[k];
}
function first(objects, names) {
    for (const obj of objects) {
        if (!object(obj)) continue;
        for (const k of names) {
            if (!Object.hasOwn(obj,k)) continue;
            const value = scalar(obj[k]);
            if (value) return value;
        }
        for (const k of Object.keys(obj).slice(0,64)) {
            if (names.includes(schemaKey(k)) && scalar(obj[k])) return scalar(obj[k]);
        }
    }
    return '';
}
const unique = list => [...new Set(list.filter(Boolean))];

// Retain only literal, labelled fields when a card mixes YAML with prose or HTML.
const labels = new Set([...Object.values(keys).flat(), ...appearanceKeys, ...figureLabels]);
function labelled(text) {
    const result = {};
    for (const line of text.split('\n').slice(0, 400)) {
        const match = line.match(/^\s*[-*#· ]*([\p{L}_][\p{L}_ -]{0,31}?)[* ]*[:：]\s*(.+)$/u);
        if (!match) continue;
        const key = schemaKey(match[1]);
        if (labels.has(key) && !Object.hasOwn(result,key)) result[key] = scalar(match[2], figureLabels.includes(key) ? buildLimit : 90);
    }
    return result;
}
function parse(text, loose = false) {
    if (typeof text !== 'string' || !text || text.length > 32000) return;
    const source = text.replace(/^\s*```(?:ya?ml|json)?\s*|\s*```\s*$/gi,'').split(/\r?\n/)
        .filter(line => !/^\s*(?:---\s*$|<[^>]+>\s*$|@@)/.test(line)).join('\n');
    try {
        const value = yaml.parse(source, { maxAliasCount: 0, logLevel: 'silent' });
        if (object(value)) return value;
    } catch { /* A partial or unconventional status panel is not a fatal error. */ }
    if (loose) return labelled(source);
}
async function booksFor(ctx, card) {
    const main = card?.data?.extensions?.world;
    const name = card?.avatar?.replace(/\.png$/i, '');
    const extra = world_info?.charLore?.find(x => x.name === name)?.extraBooks;
    const names = unique([main,ctx.chatMetadata?.world_info,...(Array.isArray(extra) ? extra : [])]).filter(n => typeof n === 'string').slice(0,5);
    const books = await Promise.all(names.map(async n => {
        let deadline;
        try {
            return await Promise.race([ctx.loadWorldInfo(n), new Promise(resolve => { deadline = setTimeout(() => resolve(null), 1200); })]);
        } catch { return null; } finally { clearTimeout(deadline); }
    }));
    if (!main || !books[0]?.entries) books.unshift(card?.data?.character_book);
    return books.flatMap(records);
}
export function sourcesFor(message, entries, opening) {
    const page = message?.swipe_id ?? 0;
    const raw = String(message?.mes ?? '');
    const vars = message?.variables;
    const scoped = Array.isArray(vars) || object(vars?.[page]) ? vars[page] : vars;
    const live = scoped?.stat_data ?? scoped?.statData ?? scoped?.status ?? message?.swipe_info?.[page]?.extra?.stat_data ?? message?.extra?.stat_data;
    const sources = [];
    const add = (data,label) => {
        if (!object(data) || !Object.keys(data).length) return;
        const wrapper = field(data,wrapperNames);
        const inner = object(wrapper) ? [wrapper,data] : [data];
        const world = inner.flatMap(x => Object.keys(x).slice(0,64).filter(k=>worldContainers.includes(schemaKey(k))).map(k=>x[k]).filter(object));
        sources.push({label,roots:inner,world:[...world,...inner]});
    };
    add(live, tr('本层 MVU'));
    const block = raw.match(/<(status[_-]?(?:block|bar|panel)|status|状态栏)(?:\s[^>]*)?>([\s\S]*?)<\/\1\s*>/i)?.[2] ?? raw.match(/```(?:status|stat_data|状态栏)\s*\n([\s\S]*?)```/i)?.[1];
    if (block) add(parse(block,true),tr('本层状态栏'));
    if (!block && /<details\b/i.test(raw)) {
        const visible = (raw.match(/<details\b[^>]*>[\s\S]*?<\/details>/gi) || []).join('\n').slice(0,20000)
            .replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<\/?(?:li|p|div|br|tr)\b[^>]*>/gi,'\n').replace(/<[^>]*>/g,'');
        const fields = labelled(visible);
        const panel = {地点: first([fields],keys.place), 时间:first([fields],keys.time), 天气:first([fields],keys.weather)};
        if (Object.values(panel).some(Boolean)) add(panel,tr('本层面板'));
    }
    if (!sources.length && opening && !message?.is_user) {
        const init = raw.match(/<initvar>\s*([\s\S]*?)<\/initvar>/i)?.[1];
        const fallback = page === 0 && entries.find(x => /^\[initvar\]/i.test(x?.comment))?.content;
        add(parse(init || fallback), tr('开场初始值'));
    }
    return sources;
}

function actorsFor(roots) {
    const actors = new Map();
    function collect(obj, fallback, depth = 0) {
        if (depth > 3 || actors.size >= 12) return;
        if (Array.isArray(obj)) { for (const row of obj.slice(0,12)) collect(row,'',depth+1); return; }
        if (!object(obj)) return;
        const name = first([obj],keys.name);
        if (name || (fallback && (first([obj],[...keys.outfit,...keys.pose,...keys.expression]) || field(obj,appearanceKeys) || Object.keys(figureFields(obj)).length))) {
            const key = name || scalar(fallback,32);
            if (key && !actors.has(key)) actors.set(key,obj);
            return;
        }
        for (const [k,v] of Object.entries(obj).slice(0,14)) if (object(v)) collect(v,k,depth+1);
    }
    for (const obj of roots) for (const k of Object.keys(obj).slice(0,64)) if (namedContainers.includes(schemaKey(k))) collect(obj[k],'');
    return actors;
}

function features(obj) {
    const look = field(obj,appearanceKeys) ?? field(obj?.appearance_and_demeanor ?? obj?.appearance_and_demeanour,appearanceKeys);
    const face = field(look ?? obj,['facial_features','面部特征']);
    const list = [face,look,obj];
    return { face:first(list,keys.face) || scalar(look), eyes:first(list,keys.eyes), hair:first(list,keys.hair), outfit:first(list,keys.outfit) };
}
// Prose-only profiles often put the complete biography on one line. Extract
// short visible traits, never pass the whole book paragraph to the director.
function proseFace(section) {
    const intro = section.match(/^\s*(?:基础信息|基本信息|外貌描写|外貌特征|外貌|容貌)\s*[:：]\s*([^\n]{1,1800})/m)?.[1];
    if (!intro) {
        const visible = section.split(/(?:personality|relationships|backstory|instructions)\s*:/i)[0].slice(0,1800);
        const traits = visible.match(/\b(?:(?:long|short|curly|wavy|straight|cropped|shoulder-length) )?(?:black|silver|brown|blond(?:e)?|golden|platinum|red|auburn|chestnut|white|violet|blue|pink|dark) hair\b|\b(?:blue|green|grey|gray|amber|golden|violet|brown|hazel|teal) eyes\b|\b(?:freckles|round glasses)\b/gi);
        return unique(traits || []).slice(0,6).join(tr('，'));
    }
    const traits = intro.match(/(?:柳叶|一字|远山|新月|细长|弯月|浓|剑|秀)眉|(?:丹凤|桃花|杏仁|狐狸|圆|杏|凤|猫|琥珀色?|宝蓝色?|碧绿|墨绿|金色|黑色|蓝色|紫色)(?:眼眸|眼睛|双眸|眼|眸|瞳)|(?:樱桃|朱红|淡粉|殷红|红|薄|朱)唇|(?:鹅蛋|瓜子|圆|方)脸|(?:长|短|微卷|齐肩|及腰)?(?:银白|雪白|乌黑|黑|白|银|金|棕|栗|红|蓝|紫)色?(?:长|短|卷|直)?发|(?:长|短|及腰)卷发|(?:圆框|金丝|银框|黑框)眼镜/g);
    return unique(traits || []).slice(0,10).join(tr('，'));
}
function profilesFor(entries, cardName, roots, actors, description, catalog = false) {
    const profiles = [];
    for (const entry of entries) {
        const title = scalar(entry.comment || entry.name,64);
        if (/规则|变量|模板|示例|性格|经历|输出|指令|状态栏|衣柜|mvu|initvar|prompt|nsfw|^cot$/i.test(title)) continue;
        const content = entry.content;
        if (content.length > 32000 || !/外貌|基础信息|容貌|外表|外观|发型|身高|体重|身材|体型|体格|身形|身段|appearance|facial_features|hair[ _]?(?:style|colou?r)|\b(?:eyes?|hair|outfit|clothing)\s*:|character_basic|physique|height|body_type|body_shape|build:|figure:/i.test(title+content)) continue;
        const tag = content.match(/<character_basic\s+character=["']([^"']+)/i)?.[1];
        const section = content.match(/<character_(?:basic|design_\w+)\b[^>]*>([\s\S]*?)(?:<\/character_|$)/i)?.[1] || content;
        const raw = parse(section,true);
        if (!raw) continue;
        const wrapper = field(raw,['character','character_profile','profile']);
        const root = raw.角色档案 || raw.人物档案 || raw.人物设定 || raw.SFW_Profile || raw.sfw_character_settings || (object(wrapper) ? wrapper : raw);
        const named = Object.keys(root).find(k=>object(root[k]) && (k===title || k===tag || k===cardName));
        const record = named ? root[named] : root;
        const detail = record.基本信息 || record.基础信息 || field(record,['basic_info']) || record;
        const cardTitle = cardName.length >= 2 && title.includes(cardName) ? cardName : '';
        const rawName = first([detail,record],keys.name) || scalar(named || tag || cardTitle || title.split(/[_·:：]/)[0],32);
        const name = catalog ? rawName.split(/[（(]|(?<=[\p{Script=Han}])[-—](?=[\p{Script=Han}])/u)[0].trim() || rawName : rawName;
        if (!name) continue;
        const aliasField = field(detail,['别号','别名','称号','aliases','alias']);
        const aliases = (Array.isArray(aliasField) ? aliasField : [aliasField]).flatMap(x => scalar(x,200).replace(/（[^）]*）|\([^)]*\)/g,'').split(/[、，,；;|/]/)).map(a=>a.trim()).filter(a=>a.length>=2 && a.length<=32);
        if (catalog && rawName !== name) {
            const other = rawName.match(/(?:本名|原名|小字|别名)[:：\s]*([\p{L}·]{2,12})/u)?.[1];
            if (other) aliases.push(other);
        }
        const names = [name,...aliases];
        const primary = Boolean(names.some(n => cardName === n || (n.length >= 2 && cardName.includes(n))) || (tag && roots.some(x=>Object.hasOwn(x,name))));
        if (!catalog && !primary && !actors.has(name) && !(name.length >= 2 && description.includes(name))) continue;
        const look = features(record);
        if (primary && !look.face && !look.hair && !look.eyes) look.face = proseFace(section);
        const figure = figureFields(record);
        if (!Object.keys(figure).length && !named && (primary || /角色名\s*[:：]|<character(?:card|_basic|_design)/i.test(section))) {
            Object.assign(figure, figureFromText(section));
        }
        if (!Object.values(look).some(Boolean) && !Object.keys(figure).length && !(catalog && (tag || first([detail],keys.name)))) continue;
        profiles.push({name,aliases,primary,look,figure});
        if (profiles.length >= (catalog ? 80 : 12)) break;
    }
    return profiles.sort((a,b)=>Number(b.primary)-Number(a.primary));
}

export async function getVisualLore(ctx, message, mode, description, card = ctx.characters[ctx.characterId]) {
    if (['FREE','REPEAT','USER','RAW_LAST'].includes(mode) || (ctx.groupId && !card)) return null;
    const entries = await booksFor(ctx, card);
    const sources = sourcesFor(message,entries,!!message && ctx.chat[0] === message);
    // Reuse the same floor and books when focusing a chosen action. Unchosen
    // alternatives are never added to the actor search or to the returned text.
    const scene = focus => describeScene(ctx, card, mode, entries, sources, description, focus);
    const current = scene('');
    const roots = sources.flatMap(x=>x.roots);
    const actors = actorsFor(roots);
    const enabled = entries.filter(usable).filter(e=>!/^@@(?:if|only)/im.test(e.content));
    const profiles = profilesFor(enabled, String(card?.name || ctx.name2 || ''), roots, actors, description, true);
    const cast = new Map();
    const register = (name, aliases = []) => {
        if (!name || name.length > 32 || /[<>{}\n`]|^\d+$|^(?:场景|世界|状态栏|人物|外貌|体型|用户列表|身材|基本信息|环境|角色|主角|地点|设定|服饰|外观|身体|世界观|服装|基础信息|appearance|profile|status|scene|character|name|world|body)$/i.test(name)) return;
        cast.set(name, unique([...(cast.get(name) || []), ...aliases]));
    };
    for (const name of actors.keys()) register(name);
    for (const p of profiles) register(p.name, p.aliases);
    for (const root of roots) for (const [name,item] of Object.entries(root).slice(0,48)) {
        if (object(item) && (first([item],keys.outfit) || field(item,appearanceKeys) || Object.keys(figureFields(item)).length)) register(scalar(name,32));
    }
    if (!current && !cast.size) return null;
    return { ...current, forAction:scene, getCast:()=>cast,
        forPerson:name=>describeScene(ctx,card,mode,entries,sources,description,'',name,profiles) };
}

function describeScene(ctx, card, mode, entries, sources, description, focus, only = '', catalog = [], omitOutfit = false) {
    // Rebuild from the same sources without their explicit clothing fields only.
    // Do not regex-strip story sentences, body details, gestures or the user's brief.
    const originalDescription = description;
    let unlockedAppearance;
    const withoutOutfit = () => unlockedAppearance ??= describeScene(ctx,card,mode,entries,sources,originalDescription,focus,only,catalog,true);
    if (focus) description += '\n' + focus;
    const roots = sources.flatMap(x=>x.roots);
    const worlds = sources.flatMap(x=>x.world);
    const nested = (keys, groups) => {
        for (const root of worlds) {
            const value = field(root,keys);
            const result = scalar(value) || unique(groups.map(names=>first([value],names))).join('·');
            if (result) return result;
        }
        return '';
    };
    const place = nested(keys.place,[['大区域','区域','region'],['具体位置','详细地点','地点','location','place']]);
    const time = nested(keys.time,[['年份','年号','year'],['月份','month'],['日期','date'],['时辰','时间段','time']]);
    const dynamic = [place,time,first(worlds,keys.weather)];
    const cardName = String(card?.name || ctx.name2 || '');
    const enabled = entries.filter(usable).filter(e=> !/^@@(?:if|only)/im.test(e.content) || (e.comment || e.name) === place);
    const defaults = [];
    const figures = [];
    const contributors = [];
    let portrait, original, actorLook, hasLook=false;
    if (mode !== 'BACKGROUND') {
        const actors = actorsFor(roots);
        const profiles = only ? catalog.filter(p=>p.name === only) : profilesFor(enabled,cardName,roots,actors,description);
        const direct = roots.flatMap(root => Object.keys(root).slice(0,32).filter(n=>object(root[n]) && n.length >= 2 && (cardName.includes(n) || description.includes(n)) && Object.keys(figureFields(root[n])).length));
        const named = unique([...actors.keys(), ...profiles.map(p=>p.name), ...direct]);
        const mentioned = named.filter(n=>description.includes(n)).sort((a,b)=>description.lastIndexOf(b)-description.lastIndexOf(a));
        const focused = mentioned.filter(n=>focus.includes(n));
        const names = only ? [only] : focused.length ? unique([...focused,...mentioned]) : unique([profiles.find(p=>p.primary)?.name, ...named.filter(n=>cardName.includes(n)),
            ...mentioned, ...profiles.map(p=>p.name),...actors.keys()]);
        if (!names.length) names.push(cardName);
        const worn = /衣|裙|袍|衫|裳|披风|外套|装束|盔甲|穿着|着装|wearing|dressed in/i.test(description);
        for (const name of names.slice(0,2)) {
            const actor = roots.map(x=>Object.hasOwn(x,name) && x[name]).find(object) || actors.get(name) ||
                (!only && name === names[0] && (field(roots[0],['主角','character','角色']) || roots[0])) || {};
            const now = features(actor);
            if (omitOutfit) delete now.outfit;
            hasLook ||= Object.values(now).some(Boolean);
            if (only) actorLook = unique(Object.values(now)).join(tr('，')).slice(0,260);
            const injury = first([actor],keys.injury);
            const state = unique([...Object.values(now), first([actor],keys.expression), first([actor],keys.pose),
                injury && !/^(无伤?|健康|正常|完好|none)$/i.test(injury) && tr('伤势：{0}', injury)]);
            const who = names.length > 1 ? tr('{0}：', name) : '';
            if (state.length) dynamic.push(who + state.join(tr('，')));
            const matched = profiles.filter(p=>p.name === name);
            const profile = matched.find(p=>Object.values(p.look).some(Boolean));
            const single = name === names[0] && (only ? cardName === name : cardName.includes(name));
            const cardFigure = single ? figureFromText(card?.description || card?.data?.description) : {};
            const bookFigure = Object.assign({}, ...matched.map(p=>p.figure).reverse());
            const currentFigure = figureFields(actor);
            const figure = describeFigure({ ...cardFigure, ...bookFigure, ...currentFigure });
            if (figure && (only || single || profile?.primary || mentioned.includes(name) || actors.size === 1 || matched.some(p=>p.primary))) {
                figures.push({ name, text:figure, source:[Object.keys(currentFigure).length && tr('本层状态'), Object.keys(bookFigure).length && tr('世界书'), Object.keys(cardFigure).length && tr('角色描述')].filter(Boolean).join(' · ') });
            }
            let base = profile?.look;
            if (!base && single) {
                const text = card?.description || card?.data?.description;
                if (typeof text === 'string') {
                    base = features(labelled(text.slice(0,5500)));
                    if (!base.face && !base.hair && !base.eyes) base.face = proseFace(text.slice(0,5500));
                }
            }
            if (omitOutfit && base) base = { ...base, outfit:undefined };
            if (name === names[0]) {
                // Stable appearance only: don't put the current gesture, injury or location on a model sheet.
                const originalFigure = describeFigure({ ...cardFigure, ...bookFigure });
                const origin = profile || Object.keys(bookFigure).length ? tr('世界书') : tr('角色描述');
                original = { name, features:unique(Object.values(base || {})).join(tr('，')).slice(0,260), featureLabel:origin,
                    faceLook:unique([base?.face,base?.eyes,base?.hair]).join(tr('，')).slice(0,240),
                    figures:originalFigure ? [{name, text:originalFigure, source:origin}] : [] };
                const stable = unique([base?.face || now.face,base?.eyes || now.eyes,base?.hair || now.hair,base?.outfit || now.outfit]);
                portrait = { name, features:stable.join(tr('，')).slice(0,260), featureLabel:profile ? tr('世界书') : base ? tr('角色描述') : tr('本层外貌'), figures:figures.slice(0,1) };
            }
            if (!base) continue;
            const look = unique([!now.face && base.face,!now.eyes && base.eyes,
                !now.hair && (only || !/发髻|披发|散发|头发|长发|短发/.test(description)) && base.hair,
                !now.outfit && (only || !worn) && base.outfit]);
            if (look.length) { defaults.push(who + look.join(tr('，'))); contributors.push(profile ? tr('世界书') : tr('角色描述')); }
        }
    }
    let location = '';
    if (place) {
        const region = enabled.find(x=>(x.comment || x.name)===place && /场景:|<region\b|location:|环境:/i.test(x.content));
        const info = region && parse(region.content);
        const rooms = Object.entries(info?.场景 || {}).filter(([k])=>k.length>=2 && description.includes(k));
        const room = rooms.sort(([a],[b])=>description.lastIndexOf(b)-description.lastIndexOf(a))[0];
        location = room ? scalar(room[1]) : first([info],['环境','景观','位置','scenery','surroundings']);
    }
    const state = unique(dynamic).join(tr('，')).slice(0,340);
    if (!omitOutfit && !state && !defaults.length && !location && !figures.length && !portrait?.features) return null;
    return { withoutOutfit:omitOutfit ? undefined : withoutOutfit, getPortrait:() => portrait, getOriginal:() => original, hasLook, actorLook, environment:unique(dynamic.slice(0,3)).join(tr('，')), figures, label:state ? unique(sources.map(s=>s.label)).join(' · ') : '', dynamic:state,
        features:defaults.join(tr('；')).slice(0,260), featureLabel:unique(contributors).join(' · '), location, place };
}
