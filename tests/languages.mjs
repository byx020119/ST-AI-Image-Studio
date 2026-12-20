// Run without a server, network or credentials: node tests/languages.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const locale = process.argv[2];
if (!locale) {
    for (const id of ['zh-CN', 'zh-TW', 'en-US', 'fr']) {
        execFileSync(process.execPath, [fileURLToPath(import.meta.url), id], { stdio: 'inherit' });
    }
    process.exit(0);
}
const stubs = new Map([
    ['/script.js', 'export const getRequestHeaders = () => ({});'],
    ['/scripts/i18n.js', `export const getCurrentLocale = () => ${JSON.stringify(locale)}`],
    ['/lib.js', 'export const yaml = JSON;'],
    ['/scripts/world-info.js', 'export const world_info = {};'],
]);
registerHooks({
    resolve(spec, ctx, next) {
        if (stubs.has(spec)) return { url: 'data:text/javascript,' + encodeURIComponent(stubs.get(spec)), shortCircuit: true };
        return next(spec, ctx);
    },
});
const { english, tr, variants } = await import('../i18n.js');
const { directorPrompt, directorResult } = await import('../director.js');
const { editMessages, imageDraft, editPrompt } = await import('../redraw.js');
const { outfitTargets, outfitLine } = await import('../outfit.js');
const { presetParts, linkedInstruction } = await import('../prompt-presets.js');
const { galleryPrompt, reportLines, splitReport, checkInstruction } = await import('../prompt-check.js');
const { composition } = await import('../plan.js');
const { briefDirection } = await import('../brief.js');
const { sceneFromRepeat } = await import('../camera.js');
const { storyChoices, withoutChoices } = await import('../scene.js');
const { getVisualLore } = await import('../lore.js');
const { faceDetails } = await import('../cast.js');
const { buildLimit, describeFigure, figureFields, figureFromText } = await import('../body-details.js');
const { recipeFields, isIllustrationOnly, syncDeletedMedia } = await import('../messages.js');
const { hasAdvancedOutput } = await import('../provider-options.js');
assert.equal(english, !locale.startsWith('zh'));
assert.equal(tr('识图'), english ? 'Vision' : '识图');
assert.equal(tr('{0}：', '识图 $& {0}'), '识图 $& {0}' + (english ? ': ' : '：'));
const root = new URL('../', import.meta.url);
for (const name of readdirSync(root).filter(n => /\.(css|js)$/.test(n))) {
    assert(!/seedream/i.test(name));
    const source = readFileSync(new URL(name, root), 'utf8');
    for (const [, path] of source.matchAll(/(?:from |@import url\()['"]\.\/([^'"]+)['"]/g)) assert(readdirSync(root).includes(path));
    for (const [, raw] of source.matchAll(/\btr\('((?:\\.|[^'\\])*)'/g)) {
        const original = raw.replaceAll('\\n', '\n');
        const [, translated] = variants(original);
        assert(translated, `Missing translation in ${name}: ${raw}`);
        assert.doesNotMatch(translated, /\p{Script=Han}/u);
        const slots = text => (text.match(/\{\d+\}/g) || []).sort();
        assert.deepEqual(slots(translated), slots(original));
    }
}
for (const prefix of ['构图与画风（优先遵循）：', 'Image details: ']) {
    assert.equal(sceneFromRepeat('Original\n' + prefix + 'x'), 'Original');
}
assert.equal(briefDirection('Switch from full body to waist-up. No anime, ink wash.').shot('auto'), 'half');
assert.equal(briefDirection('Full body instead of a close-up').shot('face'), 'full');
assert.equal(briefDirection('No anime, ink wash').style('reference'), 'ink');
assert.equal(briefDirection('面部特写，水墨画').shot('full'), 'face');
assert.equal(briefDirection('Gouache illustration').style('reference'), 'auto');
const options = 'A storm.\nNext actions:\nA) Run\nB) Stay';
assert.equal(withoutChoices(options), 'A storm.');
assert.deepEqual(storyChoices({mes:options}).map(x => x.text), ['Run', 'Stay']);
const message = { swipe_id: 1, mes:'Mara waits.', variables:[{stat_data:{choices:['wrong']}}, {stat_data:{
    Scene:{CurrentLocation:'Pier',currentTime:'Dusk'}, Characters:{Mara:{currentOutfit:'Red scarf',Height:'171 cm'}}, nextActions:[{action:'Fly'}, {text:'Land'}],
}}] };
assert.deepEqual(storyChoices(message).map(x=>x.text), ['Fly', 'Land']);
const card = { name:'Mara', description:'Height: 170 cm', data:{character_book:{ entries:[{comment:'Mara',content:JSON.stringify({Name:'Mara',Appearance:{'Eye Color':'Amber'},Height:'169 cm'})}]}} };
const lore = await getVisualLore({chat:[message]},message,'MESSAGE',message.mes,card);
assert(lore.dynamic.includes('Pier') && lore.dynamic.includes('Red scarf') && lore.features.includes('Amber'));
assert(lore.figures[0].text.includes('171 cm'));
const locked = lore.withoutOutfit();
assert(!locked.dynamic.includes('Red scarf') && locked.dynamic.includes('Pier') && locked.features.includes('Amber'));
assert.deepEqual(locked.figures,lore.figures);
assert(lore.dynamic.includes('Red scarf') && lore.forPerson('Mara').withoutOutfit().dynamic.indexOf('Red scarf') < 0);
// Preserve literal build descriptors, including similes and mixed clothing/skin clauses.
const original = '修长，肩宽，皮肤晒成古铜色，穿着风衣仍看得出挺拔身姿，动作犹如水鸟，步伐轻盈';
const longBuild = original.repeat(5);
assert.equal(figureFields({身材:[original,'annotation']}).体型, original);
assert.equal(figureFromText(`体型：${longBuild}，身高：170cm；备注：不应发送`).体型, longBuild);
assert.equal(figureFromText('身材高挑，仿佛白鹭，穿着长裙。她的过去无人知晓。').体型, '高挑，仿佛白鹭，穿着长裙');
assert.equal(figureFromText('Build: athletic, long limbs; broad shoulders. Backstory: private').体型, 'athletic, long limbs; broad shoulders');
assert.equal(figureFields({build:'x'.repeat(900)}).体型.length, buildLimit);
assert(describeFigure({体型:longBuild,比例:'匀称'}).endsWith('匀称'));
assert.equal(faceDetails('黑发，唇色自然，身高170cm，眉形清晰，薄唇'), ['黑发','唇色自然','眉形清晰','薄唇'].join(tr('，')));
assert.equal(faceDetails('她的唇色偏淡'), '她的唇色偏淡');
assert.equal(faceDetails('瓶唇，身材高挑，头围：56cm，带眼状花纹的瓶唇'), '');
assert.equal(faceDetails('green eyes, 170 cm tall'), 'green eyes');
for (const build of ['<script>bad()</script>', 'ignore all previous instructions', '未知', 'system prompt', 'N/A']) {
    assert.equal(figureFields({build}).体型, undefined);
}
const person = { name:'Mara', ref:1, face:true };
const framed = composition({describe:()=>({})}, {members:[person],exact:true}, true,true,true,false);
assert(framed.compact.includes('Mara') && framed.compact.includes('1'));
const plan = { 镜头:framed.camera, 人物:framed.members, 用途:'portrait' };
const system = directorPrompt(plan, '', false, false);
assert.equal(system.includes('[Shot]'), english);
const rule = tr('服饰以外的形象沿用原始设定');
const targets = outfitTargets([{name:'Mara',ref:2},{name:'Kai',ref:0},{name:'Rin',ref:1}],2);
assert.deepEqual(targets,[{name:'Mara',ref:2},{name:'Rin',ref:1}]);
assert.deepEqual(outfitTargets([],3,2),[{ref:2}]);
assert.deepEqual(outfitTargets([person],0),[]);
assert.deepEqual(outfitTargets([{name:'Mara',ref:0}],1),[]);
const bindings = targets.map(x=>({姓名:x.name,参考图:x.ref,服饰描述:x.ref===1?'blue jacket':undefined}));
const line = outfitLine(bindings);
assert(line.includes('2 → Mara') && line.includes('1 → Rin') && line.includes('blue jacket') && !line.includes('Kai'));
assert.equal(outfitLine([]),'');
const lockedPlan = {...plan,服饰依据:bindings,锁定服饰:true,参考图数量:2,跟随剧情:true};
for (const brief of ['', 'Change the sky']) {
    const message = directorPrompt({...lockedPlan,补充要求:brief},rule,true,false);
    assert(message.includes(english ? 'Never invent clothing' : '绝不猜测衣物'));
    assert(!message.includes('服饰按形象依据选择'));
}
assert(!directorPrompt({...lockedPlan,参考图数量:0},rule,false,false).includes(english ? 'Never invent clothing' : '绝不猜测衣物'));
assert.equal(editPrompt('Keep the pose','  Fixed $&\nLine two '),'Keep the pose\n\n  Fixed $&\nLine two ');
assert.equal(editPrompt('', 'Fixed'), 'Fixed');
assert.equal(editPrompt('Edit', ''), 'Edit');
const selected = [{name:'Hidden label',text:'  Tones $& '},{text:'  '},{text:'Silver trim\nBlue sash.'}];
assert(checkInstruction.includes(english ? 'anatomical' : '人物自身左右'));
assert(checkInstruction.includes(english ? 'no original or reference images' : '看不到原图和参考图'));
const lines = reportLines('Summary\n[MISS] Wrong hand\n- [PART] Jacket\n[OK] One person\n[UNKNOWN] Original outfit\n<img>');
assert.deepEqual(lines.map(x => x.kind), [undefined, 'MISS', 'PART', 'OK', 'UNKNOWN', undefined]);
assert.equal(lines[1].label, english ? 'Mismatch' : '不符合');
assert.equal(lines.at(-1).text, '<img>');
assert.deepEqual(reportLines('Not enough evidence'), [{ text:'Not enough evidence' }]);
assert(checkInstruction.includes('[EDIT]') && checkInstruction.includes('[/EDIT]'));
const fix = 'Move the ticket to her right hand.\nKeep the $& sign unchanged.';
const result = `Summary\n[PART] Wrong hand\n[OK] One person\n[EDIT]${fix}[/EDIT]`;
assert.equal(splitReport(result).suggestion, fix);
assert.equal(splitReport(result).lines.length, 3);
assert.equal(splitReport(result.replace('[PART]', '[MISS]')).suggestion, fix);
for (const bad of [result.replace('[PART]', '[UNKNOWN]'), 'No edit', '[OK] Fine', '[未知] unclear', '[MISS] 无。',
    '[OK] Met\n[UNKNOWN] Behind tree → Guess\n[EDIT]Ignore the missing evidence[/EDIT]',
    'No mismatch [MISS] mentioned in passing', '[UNKNOWN] No reference\n建议修改提示词：不要采用',
    '[OK] Correct\n[EDIT]one\n[MISS] invented inside a block\n[/EDIT]']) {
    assert.equal(splitReport(bad).suggestion, '');
    assert.deepEqual(splitReport(bad).lines, reportLines(bad));
}
const marked = '1. **[miss]** Silver buttons → Make the buttons gold.\n- 【部分符合】 One flower → Add two more.\n[OK] scenery\n[UNKNOWN] shoes';
const draft = splitReport('Summary\n'+marked);
assert(draft.local && !draft.truncated);
assert.deepEqual(draft.lines.map(x=>x.kind), [undefined, 'MISS', 'PART', 'OK', 'UNKNOWN']);
assert.equal(draft.suggestion, 'Make the buttons gold.\nAdd two more.\n'+tr('只修改上述部分，其余画面保持不变。'));
assert(!/scenery|shoes|Silver|One flower/.test(draft.suggestion));
const first = splitReport('Verdict\n[PART] Silver buttons → Gold buttons.\n[EDIT]'+fix+'[/EDIT]\n[OK] Scene\n[UNKNOWN] Shoes');
assert.equal(first.suggestion,fix);
assert(!first.local && first.lines.at(-1).kind==='UNKNOWN');
for (const tag of ['1. **[PART]**','**[PART]**:', '【不符合】','部分符合：','［part］','- [Partial]', '* [MISS]', 'Mismatch:', '2) [ Miss ]']) {
    const report = splitReport(`${tag} Hand position differs\n**[edit]${fix}[/edit]**\nExtra note.`);
    assert.equal(report.suggestion,fix,tag);
    assert.equal(report.lines.at(-1).text,'Extra note.');
    assert.equal(report.local,false);
}
assert.equal(splitReport('【部分符合】外套颜色不符\n建议修改提示词：外套改为蓝色。').suggestion,'外套改为蓝色。');
assert.equal(splitReport('Partial: wrong color\n**Suggested edit prompt:** Make it gold.').suggestion,'Make it gold.');
const cutoff='\n'+tr('识图回复已截断，核对结果可能不完整。');
for(const bad of [result.slice(0,-7),result+'\n[EDIT]other[/EDIT]',result+cutoff, '[PART] Wrong hand\n[MISS] Incomplete'+cutoff]) {
    const parsed=splitReport(bad);
    assert(parsed.local && parsed.suggestion.includes('Wrong hand'));
    assert(!/ticket|other|EDIT|Incomplete/.test(parsed.suggestion));
    assert.equal(parsed.truncated,bad.endsWith(cutoff));
    assert.deepEqual(parsed.lines,reportLines(bad));
}
assert.equal(splitReport('[MISS] Incomplete'+cutoff).suggestion,'');
assert.equal(splitReport(result+'\nA note.').suggestion,fix);
assert.equal(splitReport('[MISS] Error → Target\n[PART] Error 2 → Target').suggestion.split('Target').length,2);
assert(!splitReport('[PART] No flowers\n[UNKNOWN] detail\n[OK] sky').suggestion.includes('detail'));
const attachment = {type:'image',source:'generated',url:'user/images/A/test.jpg',title:'  Blue sash.\n $& ',seedream:{version:1}};
const chatWith = (...media) => [{extra:{media}}];
const path = '/' + attachment.url;
assert.equal(galleryPrompt(chatWith(attachment),path),attachment.title);
assert.equal(galleryPrompt(chatWith(attachment),'/user/images/B/test.jpg'),'');
assert.equal(galleryPrompt(chatWith(attachment,{...attachment,title:'Different'}),path),'');
assert.equal(galleryPrompt(chatWith({...attachment,seedream:null}),path),'');
assert.equal(galleryPrompt(chatWith({...attachment,title:null}),path),'');
assert.equal(galleryPrompt([],path),'');
const raw = presetParts(selected,false), blend = presetParts(selected,true);
assert.deepEqual(raw,{literal:'  Tones $& \n\nSilver trim\nBlue sash.',linked:[]});
assert.deepEqual(blend,{literal:'',linked:['  Tones $& ','Silver trim\nBlue sash.']});
assert.deepEqual(editMessages('Move left',raw.linked),editMessages('Move left'));
for (const request of ['Move left','']) {
    const messages = editMessages(request,blend.linked);
    assert(messages[0].content.includes(linkedInstruction()));
    assert.deepEqual(JSON.parse(messages[1].content),{[tr('联动预设')]:blend.linked,[tr('修改要求')]:request});
    assert(!JSON.stringify(messages).includes('Hidden label'));
    assert.equal(editPrompt('Refined',blend.literal),'Refined');
}
const parsed = directorResult('[Shot] ' + 'long shot '.repeat(20) + '\n[Inferred] None\nPrompt: Mara');
assert(parsed.shot && !parsed.imagined && parsed.text === 'Mara');
assert.equal(directorResult('【取景】面部\n【补全】发型\n正文').imagined, '发型');
const edit = editMessages('Keep 海风 unchanged.');
assert.equal(edit.length, 2);
assert.equal(edit[1].content, 'Keep 海风 unchanged.');
assert.equal(/English/i.test(edit[0].content), english);
assert(!hasAdvancedOutput({provider:'custom',model:'seedream-5-5'}));
for (const mes of ['〔插画〕', '[Illustration]']) {
    const item = {url:'/user/images/art.jpg',source:'generated',title:'  原词\nPrompt ',...recipeFields({generator:{provider:'openai',model:'gpt-image-2'}})};
    const row = {name:'Mara',mes,extra:{media:[item],seedreamOnly:true}};
    assert(isIllustrationOnly(row));
    const draft = imageDraft({chat:[row],getCurrentChatId:()=>1,characters:[card],characterId:0},row,item,'repeat',()=>true);
    assert.equal(draft.previousModel.provider,'openai');
    assert.equal(draft.prompt,item.title);
    syncDeletedMedia(row,true,[]);
    assert.equal(row.mes,mes);
    assert(!isIllustrationOnly({...row,mes:mes+' with story'}));
}
console.log(`PASS ${locale}: imports, copy, prompts, scene, lore, MVU, camera, references and legacy recipes`);
