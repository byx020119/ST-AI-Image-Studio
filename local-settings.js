import { tr } from './i18n.js';
import { probeLocal } from './browser-service.js';
import { parseWorkflow, workflowKey } from './comfy-workflow.js';
import { isLocal, localBase, localDefaults, multiCounts } from './local-images.js';
import { controlPanel } from './controlnet.js';

export function localControls({ panel, base, model, id, key, selected, update }) {
    const tools = document.createElement('div');
    tools.className = 'ais-local';
    tools.innerHTML = `<div class="ais-grid"><button type="button" data-local="test">${tr('测试连接')}</button>
        <button type="button" data-local="list">${tr('刷新模型')}</button></div><small role="status" aria-live="polite"></small>`;
    base.parentElement.after(tools);
    const workflow = document.createElement('div');
    workflow.className = 'ais-local';
    workflow.innerHTML = `<small></small><div class="ais-grid"><button type="button" data-local="import">${tr('导入工作流')}</button>
        <button type="button" data-local="reset">${tr('恢复内置')}</button></div>
        <input type="file" hidden accept=".json,application/json"><small role="status"></small>`;
    id.parentElement.after(workflow);
    const file = workflow.querySelector('input'),
        message = tools.querySelector('small'),
        status = workflow.querySelector('[role=status]');
    const [load, reset] = workflow.querySelectorAll('button');
    const detect = document.createElement('button');
    detect.type = 'button';
    detect.textContent = tr('读取 ControlNet');
    detect.dataset.local = 'controlnet';
    tools.querySelector('.ais-grid').append(detect);
    const renderControls = controlPanel({ root: workflow, selected, update });
    const buttons = tools.querySelectorAll('button');
    let controller,
        revision = 0,
        picking;
    function stop() {
        revision++;
        controller?.abort();
        controller = null;
        buttons.forEach((b) => (b.disabled = false));
        message.textContent = '';
        status.textContent = '';
    }
    function workflowStatus(item) {
        const text = item.workflows?.text,
            image = item.workflows?.image;
        const counts = multiCounts(item.workflows);
        reset.hidden = !text && !image && !counts.length;
        workflow.querySelector('small').textContent =
            tr('文生图：{0} · 图生图：{1}', text ? tr('已导入') : tr('内置'), image ? tr('已导入') : tr('内置')) +
            (counts.length ? tr(' · 多图：{0} 张', counts.join(' / ')) : tr(' · 多图需导入工作流'));
    }
    function choices(item, provider, values = []) {
        model.replaceChildren();
        if (provider === 'webui') model.add(new Option(tr('使用 WebUI 当前模型'), ''));
        if (item.model && item.model !== 'manual' && !values.includes(item.model)) values = [item.model, ...values];
        for (const name of values) if (name !== 'manual') model.add(new Option(name, name));
        model.add(new Option(tr('手动填写模型 ID'), 'manual'));
        model.value = item.model;
        id.parentElement.hidden = item.model !== 'manual';
    }
    function build() {
        stop();
        const { provider, item } = selected();
        const local = isLocal(provider);
        tools.hidden = !local;
        workflow.hidden = provider !== 'comfy';
        detect.hidden = provider !== 'webui';
        renderControls();
        base.placeholder = localDefaults[provider] || 'https://example.com/v1';
        id.maxLength = local ? 240 : 160;
        if (!local) return;
        base.parentElement.hidden = false;
        choices(item, provider);
        if (provider === 'comfy') workflowStatus(item);
    }
    base.addEventListener('input', stop);
    panel.addEventListener('close', stop);
    tools.onclick = async (event) => {
        const button = event.target.closest('button');
        if (!button || !event.isTrusted || controller || button.disabled) return;
        const { provider, item } = selected();
        if (!isLocal(provider)) return;
        if (key.value) {
            message.textContent = tr('请先保存或清空输入框中的密钥。');
            return;
        }
        const list = button === detect ? 'controlnet' : button.dataset.local === 'list';
        const current = ++revision;
        controller = new AbortController();
        buttons.forEach((b) => (b.disabled = true));
        message.textContent = tr('正在连接…');
        try {
            const baseUrl = localBase(provider, base.value.trim());
            if (baseUrl !== item.baseUrl) throw Error(tr('请先填写接口地址。'));
            const models = await probeLocal({ provider, baseUrl }, list, controller.signal);
            if (current !== revision || !panel.open) return;
            if (list === 'controlnet') {
                renderControls(models);
                message.textContent = tr('已读取 ControlNet，最多 {0} 个控制单元。', models.limit);
                return;
            }
            if (list) choices(item, provider, models);
            message.textContent = list ? tr('读取到 {0} 个模型，请选择或手动填写。', models.length) : tr('连接成功，未提交生图。');
        } catch (e) {
            if (current === revision) message.textContent = e.message;
        } finally {
            if (current === revision) {
                controller = null;
                buttons.forEach((b) => (b.disabled = false));
            }
        }
    };
    load.onclick = (e) => {
        if (!e.isTrusted) return;
        picking = revision;
        file.value = '';
        file.click();
    };
    file.onchange = async () => {
        const current = picking,
            input = file.files?.[0];
        const { provider, item } = selected();
        if (!input || provider !== 'comfy' || current !== revision) return;
        try {
            if (input.size > 128 * 1024) throw Error();
            const { graph, loads } = parseWorkflow(JSON.parse(await input.text()));
            if (revision !== current || !panel.open) return;
            const label = loads.length > 1 ? tr('{0} 张参考图', loads.length) : loads.length ? tr('图生图') : tr('文生图');
            if (!confirm(tr('导入{0}工作流？仅使用可信 API JSON。将保留负面提示词、采样器及支持的 LoRA，使用面板模型和参数。', label)))
                return;
            (item.workflows ??= {})[workflowKey(loads.length)] = graph;
            workflowStatus(item);
            status.textContent = tr('已导入{0}工作流。', label);
            update();
        } catch {
            if (current === revision)
                status.textContent = tr('导入失败。请导出标准单检查点、单 KSampler 的 API JSON（≤128 KiB），非画布 JSON。原工作流未更改。');
        } finally {
            file.value = '';
        }
    };
    reset.onclick = (e) => {
        if (!e.isTrusted || !confirm(tr('删除全部导入的工作流并恢复内置单图和文生图？'))) return;
        stop();
        const { item } = selected();
        delete item.workflows;
        workflowStatus(item);
        update();
    };
    function changeAddress() {
        const { provider, item } = selected();
        stop();
        let value = '';
        try {
            value = localBase(provider, base.value.trim());
        } catch (e) {
            message.textContent = e.message;
        }
        if (value !== item.baseUrl) {
            if (
                value &&
                provider === 'comfy' &&
                Object.keys(item.workflows ?? {}).length &&
                !confirm(tr('已导入工作流。确认在 {0} 继续使用这些工作流及其负面提示词？', value))
            ) {
                base.value = item.baseUrl;
                update();
                return;
            }
            if (provider === 'webui') {
                if (item.controlNet?.length && !confirm(tr('切换地址会清除原服务的 ControlNet 配置，继续？'))) {
                    base.value = item.baseUrl;
                    update();
                    return;
                }
                delete item.controlNet;
                renderControls();
            }
            item.model = provider === 'webui' ? '' : 'manual';
            item.id = id.value = '';
            choices(item, provider);
        }
        item.baseUrl = base.value = value;
        update();
    }
    return { build, changeAddress };
}
