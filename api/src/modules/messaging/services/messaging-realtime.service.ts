import { Injectable } from '@nestjs/common';
import { RealtimeService } from '@/core/realtime/realtime.service';
import { RealtimeTopics } from '@/core/realtime/realtime.types';
import type { PublishOptions } from '@/core/realtime/interfaces/realtime.interface';
import type { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';

/** Topic of one channel: its members (and people previewing an open channel) receive its events. */
export const channelTopic = (channelId: string) => RealtimeTopics.resource('messaging.channel', channelId);
/** Topic of the media part of a call: connections with live audio / camera in it. */
export const callTopic = (callId: string) => RealtimeTopics.resource('messaging.call', callId);
/** Realtime room of a call: which connections (tabs) have live media in it, with their mute / camera state. */
export const callRoom = (callId: string) => `messaging.call:${callId}`;

/**
 * Messaging on top of the shared realtime layer (core/realtime). Every event goes out as `messaging.<event>`.
 * Services call this after a write committed; it never throws (a realtime failure must not fail the REST call).
 *
 * Events: message.created / message.updated / message.deleted {placeholder} · reaction.updated · typing (live only)
 *   · read · channel.created / channel.updated / channel.removed / member.updated · mention.created · saved.updated
 *   · presence · call.updated · call.peer.joined / call.peer.left / call.peer.state / call.signal / call.ended.
 */
@Injectable()
export class MessagingRealtimeService {
    constructor(private readonly realtime: RealtimeService) { }

    toChannel(channelId: string, event: string, payload: unknown, options?: PublishOptions) {
        this.realtime.toTopic(channelTopic(channelId), `messaging.${event}`, payload, options);
    }

    toMembers(membershipIds: string[], event: string, payload: unknown, options?: PublishOptions) {
        this.realtime.toMembers(membershipIds, `messaging.${event}`, payload, options);
    }

    toOrganization(organizationId: string, event: string, payload: unknown, options?: PublishOptions) {
        this.realtime.toOrganization(organizationId, `messaging.${event}`, payload, options);
    }

    toCall(callId: string, event: string, payload: unknown, options?: PublishOptions) {
        this.realtime.toTopic(callTopic(callId), `messaging.${event}`, payload, options);
    }

    /** Subscribe every open connection of these members to the channel (after join / add / channel create). */
    joinChannel(membershipIds: string[], channelId: string) {
        this.realtime.subscribeMembers(membershipIds, [channelTopic(channelId)]);
    }

    leaveChannel(membershipIds: string[], channelId: string) {
        this.realtime.unsubscribeMembers(membershipIds, [channelTopic(channelId)]);
    }

    /** Preview an open channel without joining: only this tab receives its events. The connection must be the caller's. */
    async watchChannel(ctx: OrgContext, connectionId: string, channelId: string) {
        if (!(await this.realtime.ownsConnection(ctx, connectionId))) return false;
        this.realtime.subscribeConnection(connectionId, [channelTopic(channelId)]);
        return true;
    }

    async unwatchChannel(ctx: OrgContext, connectionId: string, channelId: string) {
        if (!(await this.realtime.ownsConnection(ctx, connectionId))) return false;
        this.realtime.unsubscribeConnection(connectionId, [channelTopic(channelId)]);
        return true;
    }

    /** Members left a call (REST / MCP / another tab): drop their media connections and tell the remaining peers. */
    async leaveCall(membershipIds: string[], callId: string) {
        const entries = (await this.realtime.roomMembers(callRoom(callId))).filter((e) => membershipIds.includes(e.membership_id));
        for (const e of entries) {
            await this.realtime.roomLeave(callRoom(callId), e.connection_id);
            this.realtime.unsubscribeConnection(e.connection_id, [callTopic(callId)]);
            this.toCall(callId, 'call.peer.left', { call_id: callId, peer_id: e.connection_id, membership_id: e.membership_id }, { replay: false });
        }
    }

    /** The call ended for everyone: close every media connection. */
    async endCall(callId: string) {
        this.toCall(callId, 'call.ended', { call_id: callId });
        const entries = await this.realtime.roomClear(callRoom(callId));
        for (const e of entries) this.realtime.unsubscribeConnection(e.connection_id, [callTopic(callId)]);
    }
}
