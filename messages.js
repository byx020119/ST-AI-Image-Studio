// Persist the original attachment keys for older chats and hosts that deduplicate
// standalone illustrations. The provider and model live in recipe.generator only.
export const recipeOf = item => item?.seedream;
export const recipeFields = recipe => ({ seedream: recipe });
export const standaloneFields = Object.freeze({ seedreamOnly: true });

// Old standalone SD messages copied their prompt into mes (sometimes followed
// by an MVU placeholder). Read-only projection, never a global regex on prose.
const image = '〔插画〕';
const removed = '〔插画已删除〕';
const footer = '构图与画风（优先遵循）：';
const end = /\]\.\s*(?:<StatusPlaceHolderImpl\s*\/>\s*)?$/i;
const isPicture = item => item?.source === 'generated' && !!recipeOf(item);

export function illustrationBody(message) {
    const text = message?.mes;
    if (!text || typeof text !== 'string' || message.is_user || !message.name) return text;
    const hasMedia = Boolean(message.extra?.media?.length);
    if (message.extra?.seedreamOnly && /^(?:〔插画(?:已删除)?〕|\[Illustration(?: deleted)?\])\s*(?:<StatusPlaceHolderImpl\s*\/>)?\s*$/i.test(text)) return hasMedia ? image : removed;
    if (!text.includes(' sends a picture that contains: ')) return text;
    const prefix = `[${message.name} sends a picture that contains: `;
    const start = text.lastIndexOf(prefix);
    if (start < 0 || (start && text[start-1] !== '\n')) return text;
    const suffix = text.match(end);
    if (!suffix) return text;
    const prompt = text.slice(start + prefix.length, suffix.index);
    // A normal assistant response may have echoed the old generated block at
    // its end. Only suppress a complete, signed block, never the original prose.
    const signature = prompt.lastIndexOf('\n' + footer);
    const signed = signature > 0 && !prompt.slice(signature + 1).includes('\n');
    if (start) return signed ? text.slice(0, start).trimEnd() : text;
    const previous = message.swipe_info?.[message.swipe_id ?? 0]?.extra;
    const generated = [message.extra,previous].some(x=>Array.isArray(x?.media) && x.media.some(item=>isPicture(item) && item.title === prompt));
    if (!generated && !(signed && (message.extra?.inline_image === false || previous?.inline_image === false || message.extra?.media_index !== undefined))) return text;
    return hasMedia ? image : removed;
}

export function isIllustrationOnly(message) {
    const text = illustrationBody(message);
    return (text === image || text === removed) && (text !== message.mes || message.extra?.seedreamOnly === true);
}

// A single generated illustration is a disposable message, not an edited
// response, a file attachment, or a container for other chat branches.
export function removableIllustration(message) {
    const x = message?.extra;
    if (!x || message.is_user || (message.is_system && !x.seedreamOnly) || !isIllustrationOnly(message)) return false;
    if (x.files?.length || Object.getOwnPropertyDescriptor(x, 'file')?.value || x.tool_invocations?.length || x.memory || x.reasoning || (x.display_text && x.display_text !== message.mes)) return false;
    if (message.swipes?.length > 1 || message.swipe_info?.length > 1 || (message.swipe_id ?? 0) !== 0) return false;
    if (message.swipes?.length && message.swipes[0] !== message.mes) return false;
    return !x.media?.length || x.media.every(isPicture);
}

// Reconcile legacy placeholders before assigning message indices. Persist on the
// next normal save, never issue a write just because a chat was opened.
export function withoutEmptyIllustrations(rows) {
    return rows.filter(message => {
        const x = message?.extra;
        if (!x || x.media?.length || (!x.seedreamOnly && !message.mes?.startsWith?.('['))) return true;
        if (!removableIllustration(message) || illustrationBody(message) !== removed) return true;
        const active = message.swipe_info?.[0]?.extra;
        return [x, active].some(extra => extra && (extra.media?.length || extra.files?.length || extra.memory || extra.reasoning || extra.tool_invocations?.length
            || extra.image_swipes?.length || ['image','file','video','audio'].some(k=>Object.getOwnPropertyDescriptor(extra,k)?.value)));
    });
}

// Partial removal, inline illustrations and messages with protected branches.
export function syncDeletedMedia(message, standalone, deleted) {
    const extra = message.extra;
    const id = message.swipe_id ?? 0;
    const active = message.swipe_info?.[id]?.extra;
    if (standalone) {
        const before = message.mes;
        const suffix = before.match(/\s*<StatusPlaceHolderImpl\s*\/>\s*$/i)?.[0] || '';
        extra.seedreamOnly = true;
        const label = /^\[Illustration(?: deleted)?\]/i.test(before)
            ? (extra.media?.length ? '[Illustration]' : '[Illustration deleted]')
            : (extra.media?.length ? image : removed);
        message.mes = label + suffix;
        if (message.swipes?.[id] === before) message.swipes[id] = message.mes;
        if (extra.display_text === before) delete extra.display_text;
    }
    if (!extra.media?.length) {
        for (const key of ['media','inline_image','media_display','media_index']) delete extra[key];
    }
    if (standalone || deleted.some(item=>item.title && extra.title === item.title)) {
        delete extra.title;
        delete extra.append_title;
    }
    if (active && active !== extra) {
        for (const key of ['media','media_index','media_display','inline_image','seedreamOnly']) {
            if (extra[key] === undefined) delete active[key];
            else active[key] = structuredClone(extra[key]);
        }
        if (deleted.some(item=>isPicture(item) && item.title === active.title)) {
            delete active.title;
            delete active.append_title;
        }
    }
}
