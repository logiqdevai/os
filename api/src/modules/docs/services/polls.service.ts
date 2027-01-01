import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ModuleKey, Prisma, RecordEntityType, WikiPollResultsVisibility } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { RealtimeService } from '@/core/realtime/realtime.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { orderBy, paginate, skipTake } from '@/shared/utils/pagination/pagination.utils';
import { toCsv } from '@/shared/utils/csv/csv.utils';
import { CreatePollDto, PollOptionInputDto, PollQuery, UpdatePollDto } from '../dto/poll.dto';
import { TrashService } from '@/shared/trash/trash.service';
import { MEMBER_SUMMARY_SELECT } from '@/shared/constants/person-select';

const P = {
    read: 'docs.polls.read',
    create: 'docs.polls.create',
    update: 'docs.polls.update',
    delete: 'docs.polls.delete',
    vote: 'docs.polls.vote',
    export: 'docs.polls.export',
} as const;
/** Voter avatars returned per option (named polls). The counts are always exact. */
const VOTERS_PER_OPTION = 30;
/** Realtime signal (ids only): clients refetch the poll through REST with their own permissions. */
export const POLL_UPDATED_EVENT = 'docs.poll_updated';

const POLL_INCLUDE = {
    space: { select: { id: true, name: true } },
    options: { orderBy: { sort_order: 'asc' as const } },
} satisfies Prisma.WikiPollInclude;
type PollRow = Prisma.WikiPollGetPayload<{ include: typeof POLL_INCLUDE }>;

/**
 * Polls (15 §5b): one question, 2–20 options, single or multiple choice, live results. Created in Docs or from a chat
 * composer and shared into messages as a WIKI_POLL record, where members vote inline.
 * Read `docs.polls.read`, create `docs.polls.create`, vote `docs.polls.vote`. The owner manages their own poll;
 * `docs.polls.update` / `docs.polls.delete` manage anyone's. Anonymous polls never return or export voter names.
 */
@Injectable()
export class DocsPollsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly realtime: RealtimeService,
        private readonly trash: TrashService,
    ) { }

    async findAll(ctx: OrgContext, query: PollQuery) {
        const now = new Date();
        const where: Prisma.WikiPollWhereInput = {
            organization_id: ctx.organization_id,
            archived_at: query.archived ? { not: null } : null,
            ...(query.space_id && { space_id: query.space_id }),
            ...(query.mine && { owner_membership_id: ctx.membership_id ?? '' }),
            ...(query.search && { question: { contains: query.search, mode: 'insensitive' } }),
            ...(query.status === 'OPEN' && { closed_at: null, OR: [{ closes_at: null }, { closes_at: { gt: now } }] }),
            ...(query.status === 'CLOSED' && { OR: [{ closed_at: { not: null } }, { closes_at: { lte: now } }] }),
        };
        const [rows, total] = await Promise.all([
            this.prisma.wikiPoll.findMany({ where, ...skipTake(query), orderBy: orderBy(query, ['created_at', 'updated_at', 'closes_at'], 'created_at'), include: POLL_INCLUDE }),
            this.prisma.wikiPoll.count({ where }),
        ]);
        return paginate(await this.present(ctx, rows, false), total, query);
    }

    async findOne(ctx: OrgContext, id: string) {
        const [poll] = await this.present(ctx, [await this.load(ctx, id)], true);
        return poll;
    }

    async create(ctx: OrgContext, dto: CreatePollDto) {
        const options = this.cleanOptions(dto.options);
        this.assertChoices(dto.allow_multiple ?? false, dto.max_choices ?? null, options.length);
        await this.assertSpace(ctx, dto.space_id);
        const poll = await this.prisma.$transaction(async (tx) => {
            const created = await tx.wikiPoll.create({
                data: {
                    organization_id: ctx.organization_id,
                    question: dto.question.trim(),
                    description: dto.description?.trim() || null,
                    allow_multiple: dto.allow_multiple ?? false,
                    max_choices: dto.allow_multiple ? (dto.max_choices ?? null) : null,
                    is_anonymous: dto.is_anonymous ?? false,
                    results_visibility: dto.results_visibility ?? WikiPollResultsVisibility.ALWAYS,
                    allow_vote_change: dto.allow_vote_change ?? true,
                    closes_at: this.futureDate(dto.closes_at),
                    space_id: dto.space_id ?? null,
                    created_in_channel_id: dto.created_in_channel_id ?? null,
                    owner_membership_id: ctx.membership_id,
                    created_by_user_id: ctx.user_id,
                    options: { create: options.map((label, i) => ({ label, sort_order: i })) },
                },
            });
            await this.audit.record(ctx, 'wiki_poll.created', { resource_type: 'wiki_poll', resource_id: created.id, metadata: { after: { question: created.question, options: options.length, is_anonymous: created.is_anonymous, allow_multiple: created.allow_multiple } } }, tx);
            return created;
        });
        this.events.publish(ctx, {
            event_key: 'docs.poll.created', module: ModuleKey.BUSINESS_DOCS, entity_type: RecordEntityType.WIKI_POLL, entity_id: poll.id,
            payload: { question: poll.question, options: options.length, created_in_channel_id: poll.created_in_channel_id },
            activity: { summary: `created the poll “${poll.question}”`, entity_label: poll.question },
        });
        return this.findOne(ctx, poll.id);
    }

    /**
     * Edit the question, settings and options. Options with votes can be renamed but not removed; the choice mode and
     * the anonymous setting are locked after the first vote.
     */
    async update(ctx: OrgContext, id: string, dto: UpdatePollDto) {
        const poll = await this.load(ctx, id);
        this.assertManage(ctx, poll);
        const votes = await this.prisma.wikiPollVote.count({ where: { poll_id: id } });
        if (votes && dto.is_anonymous !== undefined && dto.is_anonymous !== poll.is_anonymous) throw new ConflictException({ message: 'The anonymous setting is locked after the first vote', code: 'poll_anonymous_locked' });
        if (votes && dto.allow_multiple !== undefined && dto.allow_multiple !== poll.allow_multiple) throw new ConflictException({ message: 'Single or multiple choice is locked after the first vote', code: 'poll_choice_mode_locked' });
        await this.assertSpace(ctx, dto.space_id);
        const allowMultiple = dto.allow_multiple ?? poll.allow_multiple;
        const maxChoices = allowMultiple ? (dto.max_choices !== undefined ? dto.max_choices : poll.max_choices) : null;
        const optionCount = dto.options ? this.cleanOptions(dto.options).length : poll.options.length;
        this.assertChoices(allowMultiple, maxChoices, optionCount);

        await this.prisma.$transaction(async (tx) => {
            if (dto.options) await this.replaceOptions(tx, poll, dto.options);
            await tx.wikiPoll.update({
                where: { id },
                data: {
                    ...(dto.question !== undefined && { question: dto.question.trim() }),
                    ...(dto.description !== undefined && { description: dto.description?.trim() || null }),
                    ...(dto.is_anonymous !== undefined && { is_anonymous: dto.is_anonymous }),
                    ...(dto.results_visibility !== undefined && { results_visibility: dto.results_visibility }),
                    ...(dto.allow_vote_change !== undefined && { allow_vote_change: dto.allow_vote_change }),
                    ...(dto.closes_at !== undefined && { closes_at: dto.closes_at ? this.futureDate(dto.closes_at) : null }),
                    ...(dto.space_id !== undefined && { space_id: dto.space_id }),
                    allow_multiple: allowMultiple,
                    max_choices: maxChoices,
                },
            });
            await this.audit.record(ctx, 'wiki_poll.updated', {
                resource_type: 'wiki_poll', resource_id: id,
                metadata: { before: { question: poll.question, options: poll.options.length }, after: { ...dto, options: dto.options ? dto.options.length : undefined } },
            }, tx);
        });
        this.signal(ctx, id);
        return this.findOne(ctx, id);
    }

    async vote(ctx: OrgContext, id: string, optionIds: string[]) {
        if (!ctx.membership_id) throw new ForbiddenException({ message: 'Only members can vote', code: 'poll_vote_member_only' });
        const membershipId = ctx.membership_id;
        const poll = await this.load(ctx, id);
        if (poll.archived_at || this.isClosed(poll)) throw new BadRequestException({ message: 'This poll is closed', code: 'poll_closed' });
        const picked = [...new Set(optionIds)];
        if (picked.some((o) => !poll.options.some((x) => x.id === o))) throw new BadRequestException({ message: 'Choose from the poll’s options', code: 'poll_option_invalid' });
        if (!poll.allow_multiple && picked.length > 1) throw new BadRequestException({ message: 'Pick one option', code: 'poll_single_choice' });
        if (poll.allow_multiple && poll.max_choices && picked.length > poll.max_choices) throw new BadRequestException({ message: `Pick up to ${poll.max_choices} options`, code: 'poll_too_many_choices' });
        const existing = await this.prisma.wikiPollVote.findMany({ where: { poll_id: id, membership_id: membershipId }, select: { option_id: true } });
        if (existing.length && !poll.allow_vote_change) throw new ConflictException({ message: 'Votes on this poll cannot be changed', code: 'poll_vote_locked' });
        if (!picked.length && !existing.length) return this.findOne(ctx, id);

        await this.prisma.$transaction(async (tx) => {
            await tx.wikiPollVote.deleteMany({ where: { poll_id: id, membership_id: membershipId } });
            if (picked.length) await tx.wikiPollVote.createMany({ data: picked.map((option_id) => ({ poll_id: id, option_id, membership_id: membershipId })) });
            // Anonymous polls: the audit trail records that a vote happened, never which option.
            await this.audit.record(ctx, picked.length ? 'wiki_poll.voted' : 'wiki_poll.vote_withdrawn', {
                resource_type: 'wiki_poll', resource_id: id,
                metadata: poll.is_anonymous ? { anonymous: true } : { option_ids: picked, changed: existing.length > 0 },
            }, tx);
        });
        this.signal(ctx, id);
        return this.findOne(ctx, id);
    }

    async setClosed(ctx: OrgContext, id: string, closed: boolean) {
        const poll = await this.load(ctx, id);
        this.assertManage(ctx, poll);
        if (closed === this.isClosed(poll)) return this.findOne(ctx, id);
        // Reopening a poll whose closing time passed clears that time.
        const pastDeadline = !!poll.closes_at && poll.closes_at.getTime() <= Date.now();
        await this.prisma.wikiPoll.update({ where: { id }, data: closed ? { closed_at: new Date() } : { closed_at: null, ...(pastDeadline && { closes_at: null }) } });
        await this.audit.record(ctx, closed ? 'wiki_poll.closed' : 'wiki_poll.reopened', { resource_type: 'wiki_poll', resource_id: id });
        this.events.publish(ctx, {
            event_key: closed ? 'docs.poll.closed' : 'docs.poll.reopened', module: ModuleKey.BUSINESS_DOCS, entity_type: RecordEntityType.WIKI_POLL, entity_id: id,
            payload: { question: poll.question },
            ...(closed && { activity: { summary: `closed the poll “${poll.question}”`, entity_label: poll.question } }),
        });
        this.signal(ctx, id);
        return this.findOne(ctx, id);
    }

    async setArchived(ctx: OrgContext, id: string, archived: boolean) {
        const poll = await this.load(ctx, id);
        this.assertManage(ctx, poll);
        await this.prisma.wikiPoll.update({ where: { id }, data: { archived_at: archived ? new Date() : null, ...(archived && !poll.closed_at && { closed_at: new Date() }) } });
        await this.audit.record(ctx, archived ? 'wiki_poll.archived' : 'wiki_poll.unarchived', { resource_type: 'wiki_poll', resource_id: id });
        this.signal(ctx, id);
        return this.findOne(ctx, id);
    }

    /** Moves the poll to the Docs trash (its owner or docs.polls.delete); votes stay with it until it is deleted for good. */
    async remove(ctx: OrgContext, id: string) {
        const poll = await this.load(ctx, id);
        if (!this.canDelete(ctx, poll)) throw new ForbiddenException({ message: 'Only the poll’s owner or someone with docs.polls.delete can delete it', code: 'permission_denied', permissions: [P.delete] });
        const result = await this.trash.moveToTrash(ctx, 'wiki_poll', id);
        this.signal(ctx, id);
        return result;
    }

    /** Trash read filter: everyone's polls with docs.polls.delete, otherwise the caller's own (they need docs.polls.create). */
    trashScope(ctx: OrgContext): Prisma.WikiPollWhereInput | null {
        if (ctx.can(P.delete)) return {};
        return ctx.membership_id && ctx.can(P.create) ? { owner_membership_id: ctx.membership_id } : null;
    }

    /** CSV of the results (sensitive, audited). Named polls add one row per voter and option; anonymous polls only counts. */
    async exportCsv(ctx: OrgContext, id: string) {
        const poll = await this.load(ctx, id);
        const votes = await this.prisma.wikiPollVote.findMany({ where: { poll_id: id }, include: { membership: { select: MEMBER_SUMMARY_SELECT } }, orderBy: { created_at: 'asc' } });
        const counts = new Map<string, number>();
        for (const v of votes) counts.set(v.option_id, (counts.get(v.option_id) ?? 0) + 1);
        const header = poll.is_anonymous ? ['option', 'votes'] : ['option', 'votes', 'voter', 'voted_at'];
        const lines: unknown[][] = [];
        for (const o of poll.options) {
            lines.push(poll.is_anonymous ? [o.label, counts.get(o.id) ?? 0] : [o.label, counts.get(o.id) ?? 0, '', '']);
            if (!poll.is_anonymous) for (const v of votes.filter((x) => x.option_id === o.id)) lines.push([o.label, '', v.membership.user.email, v.created_at.toISOString()]);
        }
        await this.audit.record(ctx, 'wiki_poll.exported', { resource_type: 'wiki_poll', resource_id: id, metadata: { votes: votes.length, format: 'csv' } });
        return { filename: `poll-${id.slice(0, 8)}-results.csv`, content: toCsv(header, lines) };
    }

    // --- Helpers -------------------------------------------------------------------------

    private async load(ctx: OrgContext, id: string): Promise<PollRow> {
        const poll = await this.prisma.wikiPoll.findFirst({ where: { id, organization_id: ctx.organization_id }, include: POLL_INCLUDE });
        if (!poll) throw new NotFoundException({ message: 'Poll not found', code: 'wiki_poll_not_found' });
        return poll;
    }

    /** What the caller may see: counts per the poll's results setting, voter names on named polls (detail only). */
    private async present(ctx: OrgContext, polls: PollRow[], withVoters: boolean) {
        if (!polls.length) return [];
        const ids = polls.map((p) => p.id);
        const me = ctx.membership_id;
        const [counts, voterPairs, mine, owners] = await Promise.all([
            this.prisma.wikiPollVote.groupBy({ by: ['option_id'], where: { poll_id: { in: ids } }, _count: { _all: true } }),
            this.prisma.wikiPollVote.groupBy({ by: ['poll_id', 'membership_id'], where: { poll_id: { in: ids } } }),
            me ? this.prisma.wikiPollVote.findMany({ where: { poll_id: { in: ids }, membership_id: me }, select: { poll_id: true, option_id: true } }) : Promise.resolve([]),
            this.prisma.membership.findMany({ where: { id: { in: polls.map((p) => p.owner_membership_id).filter((x): x is string => !!x) } }, select: MEMBER_SUMMARY_SELECT }),
        ]);
        const countBy = new Map(counts.map((c) => [c.option_id, c._count._all]));
        const votersBy = new Map<string, number>();
        for (const v of voterPairs) votersBy.set(v.poll_id, (votersBy.get(v.poll_id) ?? 0) + 1);
        const ownerBy = new Map(owners.map((o) => [o.id, o]));

        return Promise.all(polls.map(async (p) => {
            const myOptionIds = mine.filter((m) => m.poll_id === p.id).map((m) => m.option_id);
            const closed = this.isClosed(p);
            const canManage = this.canManage(ctx, p);
            const visible = canManage || closed || p.results_visibility === WikiPollResultsVisibility.ALWAYS || (p.results_visibility === WikiPollResultsVisibility.AFTER_VOTE && myOptionIds.length > 0);
            const voters = withVoters && visible && !p.is_anonymous ? await this.votersByOption(p.id) : null;
            return {
                id: p.id,
                question: p.question,
                description: p.description,
                allow_multiple: p.allow_multiple,
                max_choices: p.max_choices,
                is_anonymous: p.is_anonymous,
                results_visibility: p.results_visibility,
                allow_vote_change: p.allow_vote_change,
                closes_at: p.closes_at,
                closed_at: p.closed_at,
                status: closed ? ('CLOSED' as const) : ('OPEN' as const),
                archived_at: p.archived_at,
                space: p.space,
                owner: p.owner_membership_id ? (ownerBy.get(p.owner_membership_id) ?? null) : null,
                created_in_channel_id: p.created_in_channel_id,
                created_at: p.created_at,
                updated_at: p.updated_at,
                results_visible: visible,
                total_voters: visible ? (votersBy.get(p.id) ?? 0) : null,
                options: p.options.map((o) => ({
                    id: o.id,
                    label: o.label,
                    vote_count: visible ? (countBy.get(o.id) ?? 0) : null,
                    ...(voters && { voters: voters.get(o.id) ?? [] }),
                })),
                my_option_ids: myOptionIds,
                can_vote: ctx.can(P.vote) && !!me && !closed && !p.archived_at && (p.allow_vote_change || !myOptionIds.length),
                can_manage: canManage,
                can_delete: this.canDelete(ctx, p),
                can_export: ctx.can(P.export),
            };
        }));
    }

    private async votersByOption(pollId: string) {
        const rows = await this.prisma.wikiPollVote.findMany({ where: { poll_id: pollId }, include: { membership: { select: MEMBER_SUMMARY_SELECT } }, orderBy: { created_at: 'asc' } });
        const out = new Map<string, (typeof rows)[number]['membership'][]>();
        for (const r of rows) {
            const list = out.get(r.option_id) ?? [];
            if (list.length < VOTERS_PER_OPTION) list.push(r.membership);
            out.set(r.option_id, list);
        }
        return out;
    }

    private async replaceOptions(tx: Prisma.TransactionClient, poll: PollRow, input: PollOptionInputDto[]) {
        const keepIds = input.map((o) => o.id).filter((x): x is string => !!x);
        if (keepIds.some((k) => !poll.options.some((o) => o.id === k))) throw new BadRequestException({ message: 'Option does not belong to this poll', code: 'poll_option_mismatch' });
        const removed = poll.options.filter((o) => !keepIds.includes(o.id)).map((o) => o.id);
        if (removed.length && (await tx.wikiPollVote.count({ where: { option_id: { in: removed } } }))) {
            throw new ConflictException({ message: 'Options with votes cannot be removed. Rename them instead.', code: 'poll_option_has_votes' });
        }
        if (removed.length) await tx.wikiPollOption.deleteMany({ where: { id: { in: removed } } });
        const labels = this.cleanOptions(input);
        for (const [i, o] of input.entries()) {
            if (o.id) await tx.wikiPollOption.update({ where: { id: o.id }, data: { label: labels[i], sort_order: i } });
            else await tx.wikiPollOption.create({ data: { poll_id: poll.id, label: labels[i], sort_order: i } });
        }
    }

    /** Trimmed labels; 2–20 options, no empty or duplicate labels. */
    private cleanOptions(options: PollOptionInputDto[]) {
        const labels = options.map((o) => o.label.trim());
        if (labels.length < 2) throw new BadRequestException({ message: 'Add at least two options', code: 'poll_options_too_few' });
        if (labels.some((l) => !l)) throw new BadRequestException({ message: 'Every option needs a label', code: 'poll_option_empty' });
        if (new Set(labels.map((l) => l.toLowerCase())).size !== labels.length) throw new BadRequestException({ message: 'Two options have the same label', code: 'poll_option_duplicate' });
        return labels;
    }

    private assertChoices(allowMultiple: boolean, maxChoices: number | null, optionCount: number) {
        if (allowMultiple && maxChoices != null && maxChoices > optionCount) throw new BadRequestException({ message: 'The choice limit is higher than the number of options', code: 'poll_max_choices_invalid' });
    }

    private futureDate(value: string | null | undefined) {
        if (!value) return null;
        const d = new Date(value);
        if (Number.isNaN(d.getTime()) || d.getTime() <= Date.now()) throw new BadRequestException({ message: 'The closing time must be in the future', code: 'poll_closes_at_past' });
        return d;
    }

    private async assertSpace(ctx: OrgContext, spaceId: string | null | undefined) {
        if (spaceId && !(await this.prisma.wikiSpace.count({ where: { id: spaceId, organization_id: ctx.organization_id } }))) {
            throw new BadRequestException({ message: 'Space not found', code: 'wiki_space_not_found' });
        }
    }

    private isClosed(p: { closed_at: Date | null; closes_at: Date | null }) {
        return !!p.closed_at || (!!p.closes_at && p.closes_at.getTime() <= Date.now());
    }

    private isOwner(ctx: OrgContext, p: { owner_membership_id: string | null }) {
        return !!ctx.membership_id && p.owner_membership_id === ctx.membership_id;
    }

    /** Owner (who still holds docs.polls.create) or docs.polls.update. */
    private canManage(ctx: OrgContext, p: { owner_membership_id: string | null }) {
        return ctx.can(P.update) || (this.isOwner(ctx, p) && ctx.can(P.create));
    }

    private canDelete(ctx: OrgContext, p: { owner_membership_id: string | null }) {
        return ctx.can(P.delete) || (this.isOwner(ctx, p) && ctx.can(P.create));
    }

    private assertManage(ctx: OrgContext, p: { owner_membership_id: string | null }) {
        if (!this.canManage(ctx, p)) throw new ForbiddenException({ message: 'Only the poll’s owner or someone with docs.polls.update can change it', code: 'permission_denied', permissions: [P.update] });
    }

    private signal(ctx: OrgContext, id: string) {
        this.realtime.toOrganization(ctx.organization_id, POLL_UPDATED_EVENT, { id }, { replay: false });
    }
}
