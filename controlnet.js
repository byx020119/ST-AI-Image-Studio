import { tr } from './i18n.js';

// Forge and Automatic1111 both cap always-on script arguments. Check the live
// capacity before sending any images, not just when populating the settings.
export async function controlCatalog(get) {
    const options = await get('/sdapi/v1/options');
    const count = options?.control_net_unit_count ?? (await get('/controlnet/settings'))?.control_net_unit_count;
    if (!Number.isInteger(count) || count < 1) throw Error();
    const models = (await get('/controlnet/model_list'))?.model_list;
    const modules = (await get('/controlnet/module_list'))?.module_list;
    if (!Array.isArray(models) || !Array.isArray(modules)) throw Error();
    const names = (values) => [...new Set(values.filter((name) => typeof name === 'string' && /^[^\x00-\x1f<>]{1,240}$/.test(name)))];
    const choices = { limit: Math.min(9, count), models: names(models).filter((name) => !/^none$/i.test(name)), modules: names(modules) };
    if (!choices.models.length || !choices.modules.length) throw Error();
    return choices;
}
export const weights = [0.25, 0.5, 0.65, 0.75, 0.8, 0.9, 1, 1.25, 1.5, 2];
export function supportedUnit(unit, catalog) {
    return catalog.models.includes(unit?.model) && catalog.modules.includes(unit?.module) && weights.includes(unit?.weight);
}
export function unitCount(route) {
    return Array.isArray(route.controlNet) ? Math.min(9, route.controlNet.length) : 0;
}
export async function checkUnits(route, count, get) {
    const catalog = await controlCatalog(get);
    if (count > catalog.limit || count > unitCount(route)) throw Error();
    for (let i = 0; i < count; i++) if (!supportedUnit(route.controlNet[i], catalog)) throw Error();
}
export function controlArgs(units, images) {
    return images.map((image, i) => {
        const { model, module, weight } = units[i];
        return {
            enabled: true,
            image: image.split(',')[1],
            model,
            module,
            weight,
            pixel_perfect: true,
            guidance_start: 0,
            guidance_end: 1,
            save_detected_map: false,
        };
    });
}

export function controlPanel({ root, selected, update }) {
    let catalog;
    const box = document.createElement('div');
    box.className = 'ais-controls';
    box.innerHTML = `<small></small><div class="ais-units"></div><button type="button" data-local="add-unit">${tr('添加控制单元')}</button>`;
    root.after(box);
    const add = box.querySelector('button'),
        units = box.querySelector('.ais-units');
    function render(fresh) {
        catalog = fresh;
        const { provider, item } = selected();
        box.hidden = provider !== 'webui';
        units.replaceChildren();
        if (box.hidden) return;
        const saved = item.controlNet ?? [];
        add.hidden = !catalog || saved.length >= catalog.limit;
        const stale = catalog && (saved.length > catalog.limit || saved.some((unit) => !supportedUnit(unit, catalog)));
        box.querySelector('small').textContent = stale
            ? tr('控制单元已失效，请删除或重新配置。')
            : saved.length
              ? tr('底图 1 张，另可按顺序附加 {0} 张控制图。', saved.length)
              : tr('默认单图。读取 ControlNet 后，为每张附加图添加一个控制单元。');
        saved.forEach((unit, i) => {
            const row = document.createElement('div');
            row.className = 'ais-unit';
            const remove = document.createElement('button');
            remove.type = 'button';
            remove.dataset.local = 'remove-unit';
            remove.textContent = tr('移除');
            remove.onclick = (e) => {
                if (!e.isTrusted) return;
                saved.splice(i, 1);
                render(catalog);
                update();
            };
            row.append(`ControlNet ${i + 1}`, remove);
            for (const [field, label, values] of [
                ['model', tr('控制模型'), catalog?.models],
                ['module', tr('预处理器'), catalog?.modules],
                ['weight', tr('控制权重'), weights],
            ]) {
                const tag = document.createElement('label'),
                    select = document.createElement('select');
                tag.textContent = label;
                select.dataset.unit = field;
                if (!values?.includes(unit[field])) select.add(new Option(unit[field], unit[field]));
                for (const value of values ?? []) select.add(new Option(value, value));
                select.value = unit[field];
                select.disabled = !values;
                select.onchange = () => {
                    unit[field] = field === 'weight' ? Number(select.value) : select.value;
                    render(catalog);
                    update();
                };
                tag.append(select);
                row.append(tag);
            }
            units.append(row);
        });
    }
    add.onclick = (e) => {
        if (!e.isTrusted || !catalog) return;
        const { provider, item } = selected();
        if (provider !== 'webui' || unitCount(item) >= catalog.limit) return;
        (item.controlNet ??= []).push({
            model: catalog.models[0],
            module: catalog.modules.find((v) => /^none$/i.test(v)) || catalog.modules[0],
            weight: 1,
        });
        render(catalog);
        update();
    };
    return render;
}
