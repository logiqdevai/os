import { z } from 'zod';
import { HandoverStatus, ProjectGateKind, ProjectGateStatus, ProjectReviewType } from 'generated/prisma';

/**
 * 05 §46–49, §71–74, §92–94, §102–103 — gates, reviews, checklists, handovers and closeout.
 * The same zod schemas validate REST bodies and MCP tool input.
 */

const uuid = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Use YYYY-MM-DD');
const text = (max = 5000) => z.string().trim().max(max);

// --- Gates ---------------------------------------------------------------------------------

export const CreateGateSchema = z.object({
    kind: z.nativeEnum(ProjectGateKind).optional().describe('`APPROVAL` (a sign-off, the default) or `QUALITY` (a quality check).'),
    name: text(200).min(1).describe('Name of the gate, up to 200 characters.'),
    description: text().optional().describe('What must be true for the gate to pass.'),
    milestone_id: uuid.nullable().optional().describe('Milestone of the same project the gate belongs to (UUID), or `null` for none.'),
    approver_membership_id: uuid.nullable().optional().describe('Membership ID of the person who decides the gate. They are notified when the gate is created, assigned to them or reopened.'),
    blocks_completion: z.boolean().optional().describe('When `true`, the project cannot be completed until this gate is passed or waived. Default `false`.'),
    sort_order: z.number().int().min(0).max(10_000).optional().describe('Position in the gate list (0 to 10000). Default: after the last gate.'),
});
export type CreateGateInput = z.infer<typeof CreateGateSchema>;
export const UpdateGateSchema = CreateGateSchema.partial();
export type UpdateGateInput = z.infer<typeof UpdateGateSchema>;

export const DecideGateSchema = z.object({
    decision: z.enum([ProjectGateStatus.PASSED, ProjectGateStatus.FAILED, ProjectGateStatus.WAIVED]).describe('`PASSED`, `FAILED` or `WAIVED`.'),
    comment: text(2000).optional().describe('Reason for the decision, up to 2000 characters. Required for `FAILED` and `WAIVED`.'),
}).refine((v) => v.decision === 'PASSED' || !!v.comment, { message: 'Explain why the gate failed or is waived', path: ['comment'] });
export type DecideGateInput = z.infer<typeof DecideGateSchema>;

// --- Reviews -------------------------------------------------------------------------------

export const ReviewActionSchema = z.object({
    title: text(300).min(1).describe('What needs to be done.'),
    owner_membership_id: uuid.nullable().optional().describe('Membership ID of the person responsible for the action.'),
    due_date: date.nullable().optional().meta({ description: 'Due date (`YYYY-MM-DD`).', example: '2027-01-15' }),
    task_id: uuid.nullable().optional().describe('Task created from this action (UUID). Set by the create-task endpoint; keep it when you resend the actions.'),
    done: z.boolean().optional().describe('Whether the action is done.'),
});
export type ReviewAction = z.infer<typeof ReviewActionSchema>;

export const CreateReviewSchema = z.object({
    type: z.nativeEnum(ProjectReviewType).describe('Kind of review: `KICKOFF`, `MILESTONE`, `DELIVERY`, `QUALITY`, `CUSTOMER`, `POST_PROJECT` or `RETROSPECTIVE`.'),
    title: text(200).min(1).describe('Title of the review, up to 200 characters.'),
    held_at: date.nullable().optional().meta({ description: 'Date the review took place (`YYYY-MM-DD`).', example: '2026-12-18' }),
    facilitator_membership_id: uuid.nullable().optional().describe('Membership ID of the person who ran the review.'),
    participants: z.array(uuid).max(100).optional().describe('Membership IDs of the participants (up to 100). They receive an invitation notification when the review is created.'),
    findings: text(20_000).nullable().optional().describe('Findings, in plain text or Markdown.'),
    decisions: text(20_000).nullable().optional().describe('Decisions taken during the review.'),
    went_well: text(20_000).nullable().optional().describe('What went well (retrospectives).'),
    went_wrong: text(20_000).nullable().optional().describe('What went wrong (retrospectives).'),
    root_causes: text(20_000).nullable().optional().describe('Root causes of the problems found.'),
    lessons: text(20_000).nullable().optional().describe('Lessons learned.'),
    actions: z.array(ReviewActionSchema).max(50).optional().describe('Follow-up actions (up to 50). On update the list replaces the stored actions entirely.'),
    milestone_id: uuid.nullable().optional().describe('Milestone of the same project the review relates to (UUID).'),
});
export type CreateReviewInput = z.infer<typeof CreateReviewSchema>;
export const UpdateReviewSchema = CreateReviewSchema.partial();
export type UpdateReviewInput = z.infer<typeof UpdateReviewSchema>;

// --- Checklists ----------------------------------------------------------------------------

export const CHECKLIST_PHASES = ['kickoff', 'discovery', 'development', 'qa', 'launch', 'handover', 'closeout', 'custom'] as const;

export const ChecklistItemSchema = z.object({
    title: text(300).min(1).describe('Text of the checklist item, up to 300 characters.'),
    is_required: z.boolean().optional().describe('When `true`, the item must be completed before the project can be completed. Default `false`.'),
});
export const CreateChecklistSchema = z.object({
    name: text(200).min(1).describe('Name of the checklist, up to 200 characters.'),
    phase: z.enum(CHECKLIST_PHASES).nullable().optional().describe('Project phase the checklist belongs to: `kickoff`, `discovery`, `development`, `qa`, `launch`, `handover`, `closeout` or `custom`.'),
    items: z.array(ChecklistItemSchema).max(100).optional().describe('Initial items, in order (up to 100). Only on create; use the item endpoints afterwards.'),
});
export type CreateChecklistInput = z.infer<typeof CreateChecklistSchema>;
export const UpdateChecklistSchema = CreateChecklistSchema.omit({ items: true }).partial();
export type UpdateChecklistInput = z.infer<typeof UpdateChecklistSchema>;
export type ChecklistItemInput = z.infer<typeof ChecklistItemSchema>;
export const UpdateChecklistItemSchema = ChecklistItemSchema.partial().extend({ is_completed: z.boolean().optional().describe('`true` ticks the item and records who completed it and when; `false` unticks it.'), sort_order: z.number().int().min(0).optional().describe('Position of the item in its checklist (0 or more).') });
export type UpdateChecklistItemInput = z.infer<typeof UpdateChecklistItemSchema>;

// --- Handovers -----------------------------------------------------------------------------

export const HANDOVER_TYPES = ['sales_to_delivery', 'delivery_to_support', 'development_to_qa', 'qa_to_customer', 'project_to_maintenance', 'custom'] as const;

export const HandoverDetailsSchema = z.object({
    checklist: z.array(z.object({ title: text(300).min(1), done: z.boolean().optional() })).max(50).optional().describe('Handover checklist: up to 50 entries with a `title` and a `done` flag.'),
    open_items: text(10_000).optional().describe('Work that is still open at handover.'),
    support_reference: text(500).optional().describe('Reference for the receiving support team, such as a support contract or ticket queue.'),
    contacts: text(2000).optional().describe('Key contacts for the receiving side.'),
    notes: text(10_000).optional().describe('Any other handover notes.'),
    document_ids: z.array(uuid).max(50).optional().describe('IDs of documents that belong to the handover pack (up to 50).'),
});
export const CreateHandoverSchema = z.object({
    type: z.enum(HANDOVER_TYPES).describe('Kind of handover: `sales_to_delivery`, `delivery_to_support`, `development_to_qa`, `qa_to_customer`, `project_to_maintenance` or `custom`.'),
    from_team_id: uuid.nullable().optional().describe('Team handing the project over (UUID).'),
    to_team_id: uuid.nullable().optional().describe('Team receiving the project (UUID). Its current members may accept the handover.'),
    new_owner_membership_id: uuid.nullable().optional().describe('Membership ID of the person receiving the project. They are asked to accept, and can become the project owner on acceptance.'),
    scheduled_at: date.nullable().optional().meta({ description: 'Planned handover date (`YYYY-MM-DD`).', example: '2027-01-10' }),
    details: HandoverDetailsSchema.optional().describe('The handover pack. On update it replaces the stored details entirely.'),
});
export type CreateHandoverInput = z.infer<typeof CreateHandoverSchema>;
export const UpdateHandoverSchema = CreateHandoverSchema.partial().extend({ status: z.enum([HandoverStatus.PLANNED, HandoverStatus.IN_PROGRESS, HandoverStatus.CANCELLED]).optional().describe('Move the handover to `PLANNED`, `IN_PROGRESS` or `CANCELLED`. Completion happens only by accepting it.') });
export type UpdateHandoverInput = z.infer<typeof UpdateHandoverSchema>;
export const AcceptHandoverSchema = z.object({
    /** Make the receiving person the project owner (needs projects.projects.update). */
    transfer_ownership: z.boolean().optional().describe("When `true`, the handover's new owner also becomes the project owner. Needs `projects.projects.update` on the project."),
    comment: text(2000).optional().describe('Acceptance comment, up to 2000 characters. Stored in the handover details as `acceptance_comment`.'),
});
export type AcceptHandoverInput = z.infer<typeof AcceptHandoverSchema>;

// --- Closeout ------------------------------------------------------------------------------

export const UpdateCloseoutSchema = z.object({
    final_status_summary: text(20_000).nullable().optional().describe('Final summary of where the project ended up.'),
    outstanding_items: text(20_000).nullable().optional().describe('Anything left open at closeout.'),
    lessons_learned: text(20_000).nullable().optional().describe('Lessons learned from the project.'),
    customer_outcome: text(20_000).nullable().optional().describe('The result for the customer.'),
    financial_review_ref: text(200).nullable().optional().describe('Reference to the financial review, such as a report or invoice number (up to 200 characters).'),
    documentation_document_ids: z.array(uuid).max(100).optional().describe('IDs of the final documentation documents (up to 100). Replaces the stored list.'),
    /** true records the customer's acceptance now; false clears it. */
    customer_acceptance_recorded: z.boolean().optional().describe("`true` records the customer's acceptance now (an existing timestamp is kept); `false` clears it. Needs `projects.deliverables.accept_on_behalf`."),
});
export type UpdateCloseoutInput = z.infer<typeof UpdateCloseoutSchema>;

// --- MCP wrappers --------------------------------------------------------------------------

export const ProjectIdSchema = z.object({ project_id: uuid });
export const CreateGateToolSchema = CreateGateSchema.extend({ project_id: uuid });
export const DecideGateToolSchema = z.object({ project_id: uuid, id: uuid, decision: z.enum(['PASSED', 'FAILED', 'WAIVED']), comment: text(2000).optional() });
export const CreateReviewToolSchema = CreateReviewSchema.extend({ project_id: uuid });
export const CreateHandoverToolSchema = CreateHandoverSchema.extend({ project_id: uuid });
export const UpdateChecklistItemToolSchema = UpdateChecklistItemSchema.extend({ project_id: uuid, checklist_id: uuid, id: uuid });
/** Closeout body + project id: saving the closeout and closing the project take the same input. */
export const CloseProjectToolSchema = UpdateCloseoutSchema.extend({ project_id: uuid });
/** Project id + record id (gate, review, checklist, handover). */
export const ProjectRecordIdSchema = z.object({ project_id: uuid, id: uuid });
export const UpdateGateToolSchema = UpdateGateSchema.extend({ project_id: uuid, id: uuid });
export const UpdateReviewToolSchema = UpdateReviewSchema.extend({ project_id: uuid, id: uuid });
export const ReviewActionTaskToolSchema = z.object({ project_id: uuid, id: uuid.describe('ID of the review (UUID).'), index: z.number().int().min(0).describe("Zero-based position of the action in the review's actions array.") });
export const CreateChecklistToolSchema = CreateChecklistSchema.extend({ project_id: uuid });
export const UpdateChecklistToolSchema = UpdateChecklistSchema.extend({ project_id: uuid, id: uuid });
export const AddChecklistItemToolSchema = ChecklistItemSchema.extend({ project_id: uuid, checklist_id: uuid });
export const ChecklistItemIdToolSchema = z.object({ project_id: uuid, checklist_id: uuid, id: uuid.describe('ID of the checklist item (UUID).') });
export const UpdateHandoverToolSchema = UpdateHandoverSchema.extend({ project_id: uuid, id: uuid });
export const AcceptHandoverToolSchema = AcceptHandoverSchema.extend({ project_id: uuid, id: uuid });
