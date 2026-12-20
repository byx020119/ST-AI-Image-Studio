import { tr } from './i18n.js';
// Every field comes from the open preview. No draft input, paths, image bytes or unselected branches.
export function planPanel(el) {
    el('plan-area').innerHTML = `<div id="sr-cast-box">
        <label>${tr('出场人物')}<select id="sr-cast-subject"><option value="auto">${tr('智能识别')}</option><option value="manual">${tr('手动指定')}</option><option value="empty">${tr('纯环境')}</option></select></label>
        <div id="sr-cast-controls"><small id="sr-cast-summary"></small>
        <div id="sr-manual" hidden><div id="sr-roster"></div>
        <div class="sr-bind"><input id="sr-new-name" type="text" maxlength="32" placeholder="${tr('其他人物姓名')}" aria-label="${tr('其他人物姓名')}"><button type="button" id="sr-add-member">${tr('添加')}</button></div></div>
        <div id="sr-cast"></div>
        <label>${tr('第一视角')}<select id="sr-eye"></select></label></div></div>
        <small id="sr-cast-error" role="status"></small>`;
    el('fine').insertAdjacentHTML('beforeend', `<div id="sr-identity"><label>${tr('形象依据')}<select id="sr-basis"></select></label><textarea maxlength="600" id="sr-basis-text" rows="3" aria-label="${tr('自定义形象')}" placeholder="${tr('按姓名填写外貌、体型和服饰…')}" hidden></textarea><label><input id="sr-exact" type="checkbox" checked>${tr('仅限指定人物出镜')}</label></div>`);
    el('audit-area').innerHTML =
        `<div id="sr-conflict" hidden><small id="sr-conflict-info"></small><div class="sr-mini"><button id="sr-follow-note" type="button"></button><button id="sr-keep-cast" type="button"></button></div></div>
        <button id="sr-restore-note" type="button" hidden>${tr('撤销移除冲突要求')}</button><details id="sr-audit"><summary>${tr('查看构思依据')}</summary><small id="sr-plan-text"></small></details>
        <div id="sr-stale" hidden><small>${tr('设置已改变，建议重新构思。也可保留原文，核对新设置后再生成。')}</small><div class="sr-mini"><button type="button" id="sr-redo">${tr('重新构思')}</button><button type="button" id="sr-keep">${tr('保留现有提示词')}</button></div></div>`;
}

export function composition(direction, picker, hasImage, people, globalFace, globalFigure, outfit = false) {
    const camera = direction.describe(hasImage),
        members = people ? picker?.members || [] : [];
    const names = members.map((m) => m.name);
    const parts = [], constraints = [];
    function constrain(text) {
        constraints.push(text);
        parts.push(text);
    }
    if (people && picker?.unnamedPortrait) {
        camera.主体 = tr('单人');
        constrain(tr('仅一位主要角色入镜，不添加其他人物'));
    }
    if (names.length) {
        camera.主体 = names.length === 1 ? tr('单人') : names.length === 2 ? tr('双人互动') : tr('多人场景');
        const namesText = names.map((n) => tr('「{0}」', n)).join(tr('、'));
        const castRule = picker.exact
                ? names.length === 1
                    ? tr('仅{0}一人入镜，场景中不出现旁人、其他人的肢体或倒影', namesText)
                    : tr('只允许{0}名参与者：{1}，不增添其他人物，保持各自身份和外貌', names.length, namesText)
                : tr('画面主体为{0}，可有不抢镜的背景人物', namesText);
        if (picker.exact) constrain(castRule);
        else parts.push(castRule);
        if (names.length > 1) parts.push(tr('明确各人的站位、手势归属和视线方向，不交换面容、服饰或身份'));
        if (members.some((m) => m.ref)) {
            parts.push(tr('参考图按上传顺序编号，各图只约束对应角色，未绑定者不套用别人的特征'));
            for (const m of members.filter((m) => m.ref)) {
                const face = members.length === 1 ? globalFace : m.face;
                const figure = !direction.closeUp && (members.length === 1 ? globalFigure : m.figure);
                const locks = [face && !m.observer && tr('面容'), figure && tr('身体比例')].filter(Boolean);
                constrain(tr('图{0}对应{1}{2}', m.ref, m.name, locks.length ? tr('，锁定') + locks.join(tr('和')) : ''));
            }
        } else if (hasImage)
            constrain(
                picker.editingBase
                    ? tr('保留底图中各人物各自的身份，未指定修改的部分保持不变')
                    : tr('未分配的参考图仅参考构图与氛围，不套用其中人物的脸和体型'),
            );
    }
    if (people && direction.first) {
        const viewer = picker?.eye;
        constrain(
            viewer
                ? tr('从{0}双眼看向{1}，观察者{2}参与互动但不单独出镜，不画其正脸、全身或镜中像，必要时仅手或前臂从近景边缘伸入', viewer, members
                      .filter((m) => !m.observer)
                      .map((m) => m.name)
                      .join(tr('、')), viewer)
                : tr('从画外观察者双眼所见取景，观察者本身不入镜'),
        );
    }
    if (!people) {
        camera.主体 = tr('纯环境');
        constrain(tr('只画环境，不画人物、影子和倒影'));
    }
    if (people && camera.视角 === tr('第三人称') && members.length > 1) parts.push(tr('以画外旁观者的视角同时交代各方站位和互动'));
    if (people && camera.视角 === tr('背面')) parts.push(tr('镜头只见人物背影，不转身露出正脸'));
    if (people && picker?.basis === 'card') parts.push(outfit ? tr('服饰以外的形象沿用原始设定') : tr('人物形象沿用原始设定，不随当下剧情更换衣饰外貌'));
    if (people && picker?.basis === 'ref' && hasImage) constrain(tr('有绑定的外貌和衣饰以对应参考图为准，未绑定的人物独立设计'));
    if (people && picker?.custom) constrain(tr('本次自定义人物形象：') + picker.custom);
    return {
        camera,
        text: parts.join(tr('；')),
        // After AI composition, retain only enforceable constraints and image bindings.
        compact: constraints.join(tr('；')),
        members: members.map((m) => ({
            姓名: m.name,
            身份: m.user ? tr('用户') : tr('角色'),
            视点人物: m.observer,
            参考图: m.ref || tr('未绑定'),
            锁定面容: !!m.ref && !m.observer && (members.length === 1 ? globalFace : m.face),
            锁定身材: !direction.closeUp && (members.length === 1 ? globalFigure : m.figure),
        })),
    };
}

export function describePlan(plan) {
    const c = plan.镜头;
    return [
        plan.用途 + ' · ' + plan.画幅,
        plan.取材规则,
        plan.故事摘要 && tr('已参考本聊天的剧情摘要。'),
        `${c.主体} · ${c.景别} · ${c.视角} · ${c.光影} · ${c.画风}`,
        tr('形象：') + plan.形象依据,
        ...plan.人物.map(
            (m) =>
                `${m.姓名}${m.视点人物 ? tr('（观察者）') : ''} · ${Number.isInteger(m.参考图) ? tr('图') + m.参考图 : tr('未绑定')}${m.锁定面容 ? tr(' · 锁脸') : ''}${m.锁定身材 ? tr(' · 锁身材') : ''}`,
        ),
        tr('参考图：') + plan.参考图数量 + tr(' 张 · ') + plan.参考来源,
        plan.服饰依据?.length && tr('锁定服饰') + ' · ' + plan.服饰依据.map(row => [tr('参考图{0}', row.参考图), row.姓名, row.服饰描述].filter(Boolean).join(' · ')).join(tr('；')),
        tr('上下文：') + (plan.剧情楼层数 ? tr('截至本层 ') + plan.剧情楼层数 + tr(' 条可用消息') : tr('不读取历史剧情')),
        plan.资料来源 && tr('资料：') + plan.资料来源,
        plan.可补全形象?.length && tr('形象可补全：') + plan.可补全形象.join(tr('、')),
        plan.推进动作 && tr('预演：') + plan.推进动作,
        plan.补充要求 && tr('要求：') + plan.补充要求,
        tr('构思只读文字和图号。识图与生图分别确认，才会向对应模型发送图片。'),
    ]
        .filter(Boolean)
        .join('\n');
}
