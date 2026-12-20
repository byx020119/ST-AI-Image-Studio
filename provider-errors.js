import { tr } from './i18n.js';

// Error pages can contain the entire request, auth headers, or megabytes of HTML.
// Read a bounded body on failed requests only. Never forward it to another service.
export async function errorPayload(response) {
    const limit = 32768;
    if (!response.body || Number(response.headers.get('content-length')) > limit) return null;
    const reader = response.body.getReader();
    try {
        const decoder = new TextDecoder();
        let size = 0,
            text = '';
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            if ((size += value.byteLength) > limit) {
                void reader.cancel().catch(() => {});
                return null;
            }
            text += decoder.decode(value, { stream: true });
        }
        text = (text + decoder.decode()).trim();
        try {
            return JSON.parse(text);
        } catch {
            return /^text\/plain\b/i.test(response.headers.get('content-type')) && text.length <= 500 && !/^[{[<]/.test(text)
                ? { message: text }
                : null;
        }
    } catch {
        return null;
    } finally {
        reader.releaseLock();
    }
}

// Copy only short, recognized diagnostic fields. Reject echoes rather than
// serializing payloads, exception stacks, prompts or signed URLs into the UI.
function printable(value, key, prompt) {
    if (typeof value !== 'string' && typeof value !== 'number') return '';
    const text = String(value)
        .trim()
        .replace(/https?:\/\/[^\s"'<>]+/gi, '…');
    if (
        !text ||
        text === '…' ||
        text.length > 1536 ||
        /[<>{}\u0000-\u0008\u202a-\u202e\u2066-\u2069]|(?:https?|file):|data:image|base64,|(?:^|\s)(?:[a-z]:\\|\/(?:home|Users|root|tmp|mnt|var)\/)|\b(?:authorization|cookie|bearer|basic|password|secret|api[_ -]?key|access[_ -]?token|traceback)\b|\bsk-[\w-]+|[a-z\d+/_-]{68,}|(?:prompt|提示词|image_urls?|inputs?)\s*[=:：]/i.test(
            text,
        )
    )
        return '';
    const clean = text.replace(/\s+/g, ' ');
    if (
        key &&
        [key, encodeURIComponent(key), btoa(key), ...(key.includes(':') ? [key.slice(key.indexOf(':') + 1)] : [])].some(
            (part) => part && clean.includes(part),
        )
    )
        return '';
    const brief = prompt?.trim().replace(/\s+/g, ' ');
    if (brief && (clean === brief || (brief.length >= 4 && clean.includes(brief.slice(0, 24))))) return '';
    return clean.length <= 400 ? clean : clean.slice(0, 399) + '…';
}

export function taskLabel(id, key, prompt) {
    return typeof id === 'string' && /^[-\w]{1,160}$/.test(id) && printable(id, key, prompt) ? id : '';
}

export class ProviderFailure extends Error {
    constructor(payload, status, key, prompt) {
        super('Image request failed');
        const safe = (value) => printable(value, key, prompt);
        const data = Array.isArray(payload?.data) ? payload.data[0] : payload?.data;
        const err = data?.error || payload?.error;
        let nested;
        const raw = err?.metadata?.raw;
        if (typeof raw === 'string' && raw.length < 8192 && raw.trimStart().startsWith('{')) {
            try {
                nested = JSON.parse(raw)?.error;
            } catch {
                /* Not structured data. */
            }
        }
        const validation = Array.isArray(payload?.detail) ? payload.detail[0]?.msg : payload?.detail;
        const node =
            payload?.node_errors && typeof payload.node_errors === 'object' ? Object.values(payload.node_errors)[0]?.errors?.[0] : null;
        const code = [nested?.code, err?.code, data?.error_code, payload?.error_code, data?.code, payload?.code, err?.type, node?.type]
            .map(safe)
            .find((v) => /^[a-z0-9_.:-]{1,64}$/i.test(v) && !['0', '200'].includes(v));
        const reason = [
            nested?.message,
            err?.message,
            err?.detail,
            data?.fail_reason,
            data?.failure_reason,
            data?.error_message,
            data?.result?.error?.message,
            data?.result?.error,
            data?.message,
            payload?.error_message,
            payload?.fail_reason,
            payload?.failure_reason,
            validation,
            payload?.message,
            payload?.msg,
            payload?.errors,
            node?.message,
            err,
        ]
            .map(safe)
            .find((v) => v && !/^(?:success|ok|failed|error|请求成功|成功)$/i.test(v));
        this.code = status || (/^[45]\d\d$/.test(code) ? Number(code) : 0);
        this.details = [
            status && 'HTTP ' + status,
            code && code !== String(status) && tr('错误码：{0}', code),
            reason && tr('接口返回：{0}', reason),
        ]
            .filter(Boolean)
            .join('\n');
        this.hasReason = Boolean(reason);
    }
}
