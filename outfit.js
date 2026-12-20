import { tr } from './i18n.js';

// Named people can only use their own image. Without a cast (including
// Custom), select one source explicitly rather than blending several outfits.
export function outfitTargets(members, count, selected = 1) {
    if (!count) return [];
    if (!members.length) return [{ ref: selected >= 1 && selected <= count ? selected : 1 }];
    return members.filter((m) => m.ref > 0 && m.ref <= count).map(({ name, ref }) => ({ name, ref }));
}

export function outfitLine(rows) {
    if (!rows?.length) return '';
    const labels = rows.map((row) => {
        const source = row.姓名 ? tr('图{0} → {1}', row.参考图, row.姓名) : tr('参考图{0}', row.参考图);
        return row.服饰描述 ? tr('{0}（{1}）', source, row.服饰描述) : source;
    });
    return tr(
        '服饰锁定：{0}。除本次明确要求的改动外，画面内可见的服饰款式、层次、配色、纹理和配饰均以对应参考图为准，不因剧情或旧设定换装，不混用他人的服饰。',
        labels.join(tr('；')),
    );
}

export function outfitPanel(root, state, inspect, change) {
    root.innerHTML = `<small>${tr('默认按图保留服饰，文字 AI 不看图。可手填细节，或单独确认识图后采用描述。')}</small>
        <div><select aria-label="${tr('服饰参考图')}"></select><button type="button" id="sr-outfit-read">${tr('识别服饰')}</button></div>
        <textarea rows="2" maxlength="600" id="sr-outfit-text" aria-label="${tr('参考图服饰描述')}" placeholder="${tr('选填：只写这张图中要保留的服饰细节。')}"></textarea>`;
    const select = root.querySelector('select'),
        button = root.querySelector('button'),
        field = root.querySelector('textarea');
    const descriptions = new Map();
    let selected = 1,
        active,
        optionsKey,
        reading = false;
    const source = (s, row) => s.images[row.ref - 1];
    const key = (s, row) => {
        const image = source(s, row);
        return JSON.stringify([s.scope, s.revision, row.name, row.ref, image?.kind, image?.digest]);
    };
    function rows() {
        const s = state();
        return outfitTargets(s.members, s.count, selected).map((row) => ({
            姓名: row.name,
            参考图: row.ref,
            服饰描述: descriptions.get(key(s, row))?.trim() || undefined,
        }));
    }
    function update(busy, waiting) {
        const s = state();
        const choices = s.members.length ? outfitTargets(s.members, s.count) : Array.from({ length: s.count }, (_, i) => ({ ref: i + 1 }));
        root.hidden = !choices.length;
        if (root.hidden) {
            active = null;
            return;
        }
        const next = JSON.stringify(choices);
        if (next !== optionsKey) {
            optionsKey = next;
            select.replaceChildren(
                ...choices.map(
                    (row) => new Option(row.name ? tr('图{0} · {1}', row.ref, row.name) : tr('参考图{0}', row.ref), String(row.ref)),
                ),
            );
        }
        const row = choices.find((r) => r.ref === selected) || choices[0];
        selected = row.ref;
        select.value = String(selected);
        const id = key(s, row);
        if (active !== id) {
            active = id;
            field.value = descriptions.get(id) || '';
        }
        select.disabled = busy || reading || choices.length === 1;
        button.disabled = field.disabled = busy || reading || waiting || !source(s, row);
    }
    select.onchange = () => {
        selected = Number(select.value);
        change();
    };
    field.oninput = () => {
        if (active) descriptions.set(active, field.value);
        change();
    };
    button.onclick = async (event) => {
        if (!event.isTrusted || reading || button.disabled || !active) return;
        const id = active,
            image = source(state(), { ref: selected });
        const same = () => active === id && root.isConnected && !root.hidden;
        reading = true;
        change();
        try {
            const result = await inspect(image, same);
            if (result && same()) {
                descriptions.set(id, result);
                field.value = result;
            }
        } finally {
            reading = false;
            if (root.isConnected) change();
        }
    };
    return { rows, update };
}
