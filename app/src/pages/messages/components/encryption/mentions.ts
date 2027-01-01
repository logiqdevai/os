import { MENTION_TOKEN } from "@/pages/messages/utils/message-body";

/**
 * 12 §56 — the server cannot read an encrypted message, so the browser names who it mentions (for notifications and
 * the mentions inbox). Same rules as the server's parser: `@[Name](membership id)` tokens, `@channel` / `@here`.
 */
export function mentionFields(body: string) {
    const ids = new Set<string>();
    for (const match of body.matchAll(new RegExp(MENTION_TOKEN.source, "gi"))) ids.add(match[2].toLowerCase());
    return { mentioned_membership_ids: [...ids], mentions_channel: /(^|\s)@(channel|here|everyone)\b/i.test(body) };
}
