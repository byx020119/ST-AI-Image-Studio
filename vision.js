import { tr } from './i18n.js';
import { createThumbnail, getBase64Async } from '/scripts/utils.js';
import { context, config, imageUrl, modal, currentChat, warn } from './ui.js';
import { modelTarget } from './models.js';
import { recognize } from './browser-service.js';
import { comparisonImage, referenceVisionImage } from './browser-media.js';
import { isGenerating } from '/script.js';
import { reviewResult } from './prompt-check.js';

let reading = false;
async function withVision(valid, run) {
    if (reading || !valid()) return;
    reading = true;
    try {
        const same = currentChat();
        return await run(modelTarget('vision'), () => same() && valid());
    } catch (error) {
        if (error.name !== 'AbortError') warn(error);
    } finally {
        reading = false;
    }
}

async function visionFile(input, signal) {
    let file = input?.blob ?? input;
    if (!(file instanceof Blob)) {
        const response = await fetch(imageUrl(input.url), { signal, redirect: 'error', cache: 'no-store', mode: 'same-origin' });
        if (!response.ok) throw Error(tr('原图读取失败'));
        file = await response.blob();
    }
    if (file.size > 16 * 1024 * 1024 || !/^image\/(jpeg|png|webp|gif)$/i.test(file.type))
        throw Error(tr('请选择 16 MiB 以内的 JPEG、PNG、WebP 或 GIF。'));
    return file;
}

export function checkImage(input, valid) {
    return withVision(valid, (target, live) =>
        reviewResult({
            label: target.label,
            prompt: input.title,
            live,
            gallery: Boolean(input.blob),
            hasChat: Boolean(context().getCurrentChatId()),
            busy: isGenerating,
            prepare: async (signal) => comparisonImage(await visionFile(input, signal), signal),
            compare: (image, prompt, signal, review) => recognize(target.request, image, prompt, signal, review),
        }),
    );
}

export function describe(input, valid = () => true, outfit = false) {
    return withVision(valid, (target, live) => describeImage(input, target, live, outfit));
}

async function describeImage(input, target, live, outfit) {
    const box = modal(
        tr('识图 · {0}', target.label),
        `<img class="ais-vision-preview" alt="${tr('待识别图片')}" hidden><label>${tr('想了解什么？')}<textarea rows="5" maxlength="3000"></textarea></label>
        <small role="status">${tr('正在处理本地图片…')}</small><div class="ais-row"><button data-do="submit" class="ais-primary" disabled>${tr('确认识图 · 按量计费')}</button></div>
        <section hidden><label>${tr('识图结果 · 可编辑')}<textarea rows="7"></textarea></label><div class="ais-row"><button data-do="copy">${tr('复制')}</button><button data-do="draft">${tr('填入草稿')}</button><button data-do="save">${tr('写入聊天')}</button></div></section>`,
    );
    const [question, result] = box.querySelectorAll('textarea'),
        status = box.querySelector('small'),
        photo = box.querySelector('img');
    const btn = (k) => box.querySelector(`[data-do=${k}]`),
        submit = btn('submit');
    const controller = new AbortController();
    const done = new Promise((r) =>
        box.addEventListener(
            'close',
            () => {
                controller.abort();
                r();
            },
            { once: true },
        ),
    );
    let adopted;
    question.value = outfit
        ? tr(
              '只描述图中实际可见的服饰和配饰：款式、层次、颜色、图案、材质和位置。多人时按画面位置区分。不猜测看不见的部分，不描写身体、面容或背景。用简短中文，不超过 200 字。',
          )
        : config().question;
    if (outfit) btn('draft').textContent = tr('采用服饰描述');
    box.showModal();
    try {
        let image;
        if (outfit) image = await referenceVisionImage(input, controller.signal);
        else {
            const file = await visionFile(input, controller.signal);
            image = await createThumbnail(await getBase64Async(file), 1920, 1920, 'image/jpeg');
        }
        if (!live() || !box.open) return;
        if (!image.startsWith('data:image/jpeg;base64,') || image.length > 12 * 1024 * 1024) throw Error(tr('图片过大或无法解码。'));
        photo.src = image;
        photo.hidden = false;
        status.textContent = tr('只发送这张图片和问题，不发送聊天或角色资料。');
        const timer = setTimeout(() => {
            submit.disabled = false;
        }, 450);
        submit.onclick = async (e) => {
            if (!e.isTrusted || submit.disabled || !box.open || !live() || !question.value.trim()) return;
            submit.disabled = question.disabled = true;
            status.textContent = tr('正在识图，请勿重复提交…');
            try {
                const caption = await recognize(target.request, image, question.value.trim(), controller.signal);
                if (!live() || !box.open) return box.close();
                if (!caption?.trim()) throw Error(tr('没有收到有效描述'));
                result.value = caption;
                box.querySelector('section').hidden = false;
                submit.parentElement.hidden = true;
                btn('save').hidden = outfit || input?.source === 'generated' || !context().getCurrentChatId();
                status.textContent = outfit
                    ? tr('请核对服饰描述。采用后用于本次构思和绘图，不写入聊天输入框。')
                    : tr('已提交识图。可编辑，关闭不会改动聊天或原提示词。');
                result.scrollIntoView({ block: 'nearest' });
            } catch (error) {
                status.textContent = error.message + tr('。本次不自动重试，请先核对用量。');
            }
        };
        btn('copy').onclick = async () => {
            try {
                await navigator.clipboard.writeText(result.value);
                status.textContent = tr('已复制');
            } catch {
                result.select();
                status.textContent = tr('请长按复制。');
            }
        };
        btn('draft').onclick = (e) => {
            if (!e.isTrusted || !live() || !result.value.trim()) return;
            if (outfit) {
                if (result.value.trim().length > 600) {
                    status.textContent = tr('请将服饰描述缩短到 600 字符以内。');
                    return;
                }
                adopted = result.value.trim();
                return box.close();
            }
            const input = document.getElementById('send_textarea');
            input.value += (input.value ? '\n' : '') + result.value;
            input.dispatchEvent(new Event('input', { bubbles: true }));
            box.close();
        };
        btn('save').onclick = async (e) => {
            if (outfit || !e.isTrusted || !live() || !result.value.trim() || !context().getCurrentChatId() || input?.source === 'generated')
                return;
            if (!confirm(tr('将这段描述作为独立文字写入聊天？不会自动回复。')) || !live()) return;
            btn('save').disabled = true;
            const c = context(),
                row = {
                    name: c.name1,
                    is_user: true,
                    is_system: false,
                    send_date: new Date().toISOString(),
                    mes: tr('【图片描述】') + result.value,
                    extra: {},
                };
            c.chat.push(row);
            c.addOneMessage(row);
            box.close();
            await c.saveChat();
        };
        await done;
        clearTimeout(timer);
        return adopted;
    } catch (err) {
        if (box.open) warn(err);
    } finally {
        controller.abort();
        box.remove();
    }
}
