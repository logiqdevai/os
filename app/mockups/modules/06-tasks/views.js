/* =====================================================================================================================
   TASKS APP — module 06 (docs/features/06-task-management.md). Linear-style: fast lists, board, cycles, releases.
   =====================================================================================================================
   SCHEMA-ALIGNED to api/prisma/schema.prisma: Task, TaskStatus, TaskType, TaskLabel, TaskLabelAssignment, TaskAssignee, TaskDependency, TaskChecklistItem, TaskComment, TaskAttachment, TaskLink, TaskStatusHistory,
   TaskWatcher, Cycle, Release, ReleaseDeployment, Team.task_key. Enums are real values: TaskStatusCategory (BACKLOG, TODO, IN_PROGRESS, IN_REVIEW, BLOCKED, DONE, CANCELLED), TaskPriority (NONE, LOW, MEDIUM, HIGH,
   URGENT), TaskDependencyType (BLOCKS, RELATED, DUPLICATE_OF), CycleStatus (PLANNED, ACTIVE, COMPLETED, CANCELLED), ReleaseStatus (PLANNED, IN_PROGRESS, RELEASED, CANCELLED), DeploymentStatus (PENDING, IN_PROGRESS,
   SUCCEEDED, FAILED, ROLLED_BACK), TaskCommentVisibility (INTERNAL, CUSTOMER_VISIBLE).
   Permission keys: tasks.tasks.* (read, create, update, delete*, archive, assign), tasks.comments.internal.read, tasks.workflows.manage, tasks.cycles.manage, tasks.releases.manage, tasks.bulk.execute, tasks.workload.read.
   Archive / restore: Task.archived_at (tasks.tasks.archive). Task type: Task.type_id → TaskType (null = "No type"). Repeat: the rule is a 20 ScheduledJob (module TASKS, key tasks.recurrence.<task id>); copies point at
   their original through Task.recurring_template_task_id.
   Comment tags (legend in README.md): @screen @route @perm @api @mcp @data @ui @states @audit @note @gap. Every screen ends with a "Data model" footer (REVIEW-ONLY, do not ship).

   RULES THAT APPLY TO EVERY SCREEN HERE:
     - The task KEY is Team.task_key + Task.number (e.g. WEB-142). Task.number is sequential per organization; the key prefix is the team's task_key. A task without a team has no prefix and shows its number only.
     - STATUS is organization-defined (TaskStatus: per team and/or project type, with allowed_transitions) but every status maps to a fixed TaskStatusCategory. Code, boards and reports rely on the CATEGORY, never the name.
       Every change writes a TaskStatusHistory row (seconds_in_previous feeds cycle time and lead time).
     - Task.blocked / blocked_reason is a flag independent of status; it is also derived from open TaskDependency BLOCKS rows. Show both reasons.
     - Customer visibility is opt-in: Task.customer_visible and TaskComment.visibility = CUSTOMER_VISIBLE. INTERNAL comments need tasks.comments.internal.read and never reach the portal (07). Enforce on the server.
     - Tasks LINK, they do not own: project/workstream/milestone (05), documents (17), tickets (13), CRM records (02), time (18). Links use TaskLink (entity_type = RecordEntityType) or typed columns.
     - Effort: estimate_points / estimate_hours are planned; actual_hours is the sum of time entries (18). Never edit actual_hours by hand.
     - Lists are keyboard-first (j/k, c create, s status, a assign, p priority), optimistic UI, cursor pagination + virtualization beyond ~50 rows, filtered server-side by branch/team/project scope.
   ===================================================================================================================== */
(function () {
  const U = window.UI;
  const { E, ES, head, btn, cd, sw, cb, sel, stat, search, who, tok, kv, muted, more, callout, dm, tabs, pane } = U;
  const I = (n, s) => LQ.icon(n, s);
  const AV = LQ.av;
  const th = (a) => "<thead><tr>" + a.map((x) => "<th" + (x[0] === ">" ? ' class="num"' : "") + ">" + x.replace(/^>/, "") + "</th>").join("") + "</tr></thead>";
  const tbl = (cols, rows) => '<div class="panel" style="margin-top:0"><table>' + th(cols) + "<tbody>" + rows.map((r) => "<tr>" + r.map((c, i) => "<td" + (cols[i][0] === ">" ? ' class="num"' : "") + ">" + c + "</td>").join("") + "</tr>").join("") + "</tbody></table></div>";
  const bar = (p, tone) => '<span class="bar"><i style="width:' + p + "%" + (tone ? ";background:var(--" + tone + ")" : "") + '"></i></span>' + p + "%";
  const ink = (t) => '<span class="ink">' + t + "</span>";
  const PEOPLE = { AM: ["Anna Meyer", ""], MS: ["Marco Silva", "g"], SJ: ["Sofia Jensen", "y"], JK: ["Jonas Koch", "r"], KL: ["Kim Lund", "p"] };
  const av = (a) => AV(a, PEOPLE[a][1]);
  const wh = (a) => who(a, PEOPLE[a][1], PEOPLE[a][0], "");

  /* @impl statusGlyph(category): icon by TaskStatusCategory, never by status name. BACKLOG dashed circle, TODO empty circle, IN_PROGRESS half-filled yellow, IN_REVIEW three-quarter purple, BLOCKED red,
       DONE filled blue check, CANCELLED struck circle. Colours are semantic tokens so light and dark both work. */
  const CAT = { BACKLOG: "var(--ash)", TODO: "var(--mute)", IN_PROGRESS: "var(--yellow)", IN_REVIEW: "var(--purple)", BLOCKED: "var(--red)", DONE: "var(--blue)", CANCELLED: "var(--ash)" };
  function glyph(c) {
    const col = CAT[c], w = (x) => '<svg width="14" height="14" viewBox="0 0 14 14" fill="none" style="flex:none" title="TaskStatusCategory ' + c + '">' + x + "</svg>";
    if (c === "BACKLOG") return w('<circle cx="7" cy="7" r="5.5" stroke="' + col + '" stroke-width="1.5" stroke-dasharray="2 2"/>');
    if (c === "TODO") return w('<circle cx="7" cy="7" r="5.5" stroke="' + col + '" stroke-width="1.5"/>');
    if (c === "IN_PROGRESS") return w('<circle cx="7" cy="7" r="5.5" stroke="' + col + '" stroke-width="1.5"/><path d="M7 3.5a3.5 3.5 0 0 1 0 7z" fill="' + col + '"/>');
    if (c === "IN_REVIEW") return w('<circle cx="7" cy="7" r="5.5" stroke="' + col + '" stroke-width="1.5"/><path d="M7 3.5a3.5 3.5 0 0 1 3.5 3.5a3.5 3.5 0 0 1-3.5 3.5V7z" fill="' + col + '"/>');
    if (c === "BLOCKED") return w('<circle cx="7" cy="7" r="5.5" stroke="' + col + '" stroke-width="1.5"/><path d="M4.5 7h5" stroke="' + col + '" stroke-width="1.6" stroke-linecap="round"/>');
    if (c === "CANCELLED") return w('<circle cx="7" cy="7" r="5.5" stroke="' + col + '" stroke-width="1.5"/><path d="M4.8 4.8l4.4 4.4M9.2 4.8l-4.4 4.4" stroke="' + col + '" stroke-width="1.3" stroke-linecap="round"/>');
    return w('<circle cx="7" cy="7" r="6.25" fill="' + col + '"/><path d="M4.5 7.2l1.7 1.7 3.3-3.4" stroke="var(--on-accent)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>');
  }
  /* @impl priorityGlyph(TaskPriority): URGENT red square "!", HIGH/MEDIUM/LOW 3/2/1 bars, NONE dim bars. */
  function pr(v) {
    if (v === "URGENT") return '<span class="prio-urg" title="TaskPriority URGENT">!</span>';
    const n = { HIGH: 3, MEDIUM: 2, LOW: 1, NONE: 0 }[v], h = [4, 7, 10];
    return '<svg width="14" height="14" viewBox="0 0 14 14" style="flex:none;color:var(--mute)" title="TaskPriority ' + v + '">' + h.map((x, i) => '<rect x="' + (1 + i * 4.5) + '" y="' + (12 - x) + '" width="3" height="' + x + '" rx="1" fill="currentColor" opacity="' + (i < n ? 1 : 0.2) + '"/>').join("") + "</svg>";
  }
  /* @impl TaskTypeIcon(type): icon from TaskType.icon (kebab-case lucide name: square-check, bug, sparkles, trending-up, wrench; anything else → Tag), tone from TaskType.color (theme token name, e.g. neutral,
       danger, violet, info → semantic tokens; never a hard-coded colour). A task with type_id null shows no icon. Real defaults: api/src/modules/tasks/utils/task-defaults.utils.ts DEFAULT_TASK_TYPES. */
  const TYPES = {
    task: ["Task", "var(--mute)", '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m9 12 2 2 4-4"/>'],
    bug: ["Bug", "var(--red)", '<rect x="8" y="6" width="8" height="14" rx="4"/><path d="M12 20v-9M8 13H4M20 13h-4M9 7 7 4M15 7l2-3M8 17l-3 2M16 17l3 2"/>'],
    feature: ["Feature", "var(--purple)", '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 17v4M17 19h4"/>'],
    improvement: ["Improvement", "var(--blue)", '<path d="M22 7 13.5 15.5 8.5 10.5 2 17"/><path d="M16 7h6v6"/>'],
    chore: ["Chore", "var(--mute)", '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z"/>'],
  };
  const ty = (slug, s) => { const t = TYPES[slug]; return t ? '<svg width="' + (s || 14) + '" height="' + (s || 14) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex:none;color:' + t[1] + '"><title>Type: ' + t[0] + "</title>" + t[2] + "</svg>" : ""; };
  const tyName = (slug) => (TYPES[slug] ? ty(slug) + " " + TYPES[slug][0] : muted("No type"));
  /* @impl Repeat glyph (lucide Repeat). kind "copy" = Task.recurring_template_task_id is set (a copy made by a repeat rule), muted. kind "rule" = the original that holds an ACTIVE rule, info tone. */
  const rp = (kind, s) => '<svg width="' + (s || 13) + '" height="' + (s || 13) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex:none;color:' + (kind === "rule" ? "var(--blue)" : "var(--mute)") + '"><title>' + (kind === "rule" ? "Repeats (has a repeat rule)" : "Copy of a repeating task") + '</title><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>';
  const lbl = (n, c) => '<span class="badge ' + c + '">' + n + "</span>";
  const CATLBL = { BACKLOG: "Backlog", TODO: "Todo", IN_PROGRESS: "In progress", IN_REVIEW: "In review", BLOCKED: "Blocked", DONE: "Done", CANCELLED: "Canceled" };

  /* key, title, category, status name, priority, labels, project, assignee, due, points, type slug (TaskType.slug, null = no type), repeat ("rule" original with a rule | "copy" made by a rule | null) */
  const T = [
    ["WEB-142", "Rebuild pricing page hero with new brand system", "IN_PROGRESS", "In progress", "HIGH", [["Frontend", "blue"]], "Acme Rebrand Website", "MS", "Nov 14", 3, "feature", null],
    ["WEB-139", "Stripe webhook retries failing intermittently", "IN_REVIEW", "In review", "URGENT", [["Bug", "red"], ["Billing", "purple"]], "Stripe Billing Migration", "AM", "Nov 12", 5, "bug", null],
    ["MOB-87", "Offline mode for task sync", "IN_PROGRESS", "In progress", "MEDIUM", [["Feature", "green"]], "Mobile App v2", "SJ", "Nov 20", 8, "feature", null],
    ["WEB-151", "Client approval flow for design deliverables", "BLOCKED", "Blocked", "HIGH", [["Portal", "purple"]], "Customer Portal Build", "MS", "Nov 18", 5, "feature", null],
    ["WEB-148", "Add VAT number validation to checkout", "TODO", "Todo", "MEDIUM", [["Billing", "purple"]], "Stripe Billing Migration", "AM", "Nov 19", 2, "improvement", null],
    ["WEB-158", "Weekly dependency update review", "TODO", "Todo", "MEDIUM", [["Tech debt", "yellow"]], "Acme Rebrand Website", "JK", "Oct 26", 1, "chore", "rule"],
    ["WEB-171", "Weekly dependency update review", "TODO", "Todo", "MEDIUM", [["Tech debt", "yellow"]], "Acme Rebrand Website", "JK", "Nov 9", 1, "chore", "copy"],
    ["DES-33", "Illustration set for onboarding emails", "TODO", "Todo", "LOW", [["Design", "yellow"]], "Brand Strategy Sprint", "SJ", "Nov 25", 3, "task", null],
    ["MOB-92", "Push notification permission copy", "TODO", "Todo", "NONE", [], "Mobile App v2", "JK", "—", 1, null, null],
    ["WEB-120", "Migrate analytics events to new schema", "BACKLOG", "Backlog", "LOW", [["Tech debt", "yellow"]], "Data Warehouse Setup", "AM", "—", 5, "chore", null],
    ["WEB-117", "Support dark mode in embedded widgets", "BACKLOG", "Backlog", "LOW", [["Frontend", "blue"]], "Acme Rebrand Website", "MS", "—", 3, "improvement", null],
    ["MOB-71", "Investigate cold-start performance on Android", "BACKLOG", "Backlog", "MEDIUM", [["Bug", "red"]], "Mobile App v2", "JK", "—", 5, "bug", null],
    ["WEB-131", "Publish the new case study template", "DONE", "Done", "LOW", [["Content", "green"]], "Acme Rebrand Website", "SJ", "Nov 5", 2, "task", null],
  ];
  /* @impl Task row: priority · key · status glyph · TYPE icon (Display property "type", hidden with ?hide=type; tooltip = TaskType.name) · REPEAT icon · title · labels · project · due · assignee.
     @data Task.type (id, name, icon, color) from the list payload · Task.recurring_template_task_id (copy marker) · Task.has_recurrence (original marker: GET /tasks, GET /tasks/board and
           GET /tasks/:id set it when a ScheduledJob tasks.recurrence.<id> is ACTIVE or PAUSED; one keyed lookup per page)
     @ui   TaskRepeatMarker (app/src/pages/tasks/components/task-badges.tsx): original = info tone "Repeating task", copy = muted "Copy of a repeating task". */
  const rowH = (r, sel) => '<div class="tk-row' + (sel ? " sel" : "") + '">' + pr(r[4]) + '<span class="id">' + r[0] + "</span>" + glyph(r[2]) + ty(r[10]) + (r[11] ? rp(r[11]) : "") + '<span class="t">' + r[1] + "</span>" + '<span class="lbls">' + r[5].map((l) => lbl(l[0], l[1])).join("") + "</span>" + '<span class="proj">' + I("folder", 12) + r[6] + '</span><span class="due">' + r[8] + "</span>" + av(r[7]) + "</div>";
  const group = (cat, rows, selKey) => '<div class="tk-grp"><div class="tk-grp-h">' + glyph(cat) + "<b>" + CATLBL[cat] + '</b><span class="n">' + rows.length + '</span><button class="btn ghost sm icon" style="margin-left:auto">' + I("plus", 14) + "</button></div>" + rows.map((r) => rowH(r, r[0] === selKey)).join("") + "</div>";
  const bar2 = (title, extra) => '<div class="tk-head"><div class="tk-title">' + I("tasks", 16) + " " + title + '</div><span style="flex:1"></span>' + extra + "</div>";

  /* =====================================================================================================================
     MY TASKS (spec §3, §5, §12)
     @route  /tasks/mine?group=status|priority|project&view=
     @perm   VIEW tasks.tasks.read · create tasks.tasks.create · edit inline tasks.tasks.update · assign tasks.tasks.assign · bulk tasks.bulk.execute · delete tasks.tasks.delete*
     @api    GET /tasks?assignee=me&status_category=&label=&cycle=&sort=&cursor= · POST /tasks · PATCH /tasks/:id (status_id, priority, assignees (TaskAssignee), due_date, estimate_points)
     @mcp    tasks_tasks_list · tasks_tasks_get · tasks_tasks_create · tasks_tasks_update · tasks_tasks_assign
     @data   Task (number, title, status_id, priority, assignees (TaskAssignee), due_date, estimate_points, project_id, blocked) · Team.task_key (key prefix) · TaskStatus.category · TaskLabelAssignment/TaskLabel · TaskAssignee (extra assignees)
     @ui     div-grid rows (not <table>) with roving tabindex, Popover+Command pickers for status/assignee/priority (shadcn), Badge, Avatar, ToggleGroup for the view switch
     @states loading skeleton rows · empty ("Nothing assigned to you") · error · no-access
     @audit  every inline edit writes audit_events and a TaskStatusHistory row for status changes
     @note   "My tasks" = a TaskAssignee row for me. Grouping, order and visible columns ("Display") are per-user SavedView rows (entity_type TASK, module 02 platform table).
             Row highlight = keyboard focus / open peek.
     ===================================================================================================================== */
  function mine() {
    const g = (c) => T.filter((r) => r[2] === c && r[7] !== "KL");
    return '<div class="tk">' + bar2("My tasks <span class='badge'>10</span>", '<button class="btn sm">' + I("filter", 13) + ' Filter</button><button class="btn sm">' + I("sort", 13) + " Display</button>" + btn("New task", "plus", "sm primary")) +
      '<div style="padding:8px 20px;border-bottom:1px solid var(--hairline)">' + window.UI.filters.filterBar([["Assignee", "is", "Me"], ["Status category", "is not", "Done"]], sel("Group: Status") + sel("Order: Priority") + sel("List", "list") + btn("Save view", "plus", "sm")) + "</div>" +
      '<div class="tk-list">' + ["IN_REVIEW", "IN_PROGRESS", "BLOCKED", "TODO", "BACKLOG"].map((c) => group(c, g(c), "WEB-142")).join("") + "</div>" +
      '<div style="padding:16px 20px">' + dm(["Task · number, title, status_id, priority, assignees (TaskAssignee), due_date, estimate_points, blocked, project_id", "Team · task_key", "TaskStatus · category · TaskLabel · TaskAssignee", "SavedView · entity_type TASK (columns, grouping, sorting)"], []) + "</div></div>";
  }

  /* =====================================================================================================================
     TEAM BOARD (spec §4–5)
     @route  /tasks/teams/:teamSlug/board?cycle=&project=&assignee=&label=
     @perm   VIEW tasks.tasks.read · move cards tasks.tasks.update (only to statuses in allowed_transitions)
     @api    GET /tasks?team_id=&group=status · PATCH /tasks/:id {status_id, rank}
     @mcp    tasks_tasks_update
     @data   Task (status_id, rank, priority, assignees (TaskAssignee), estimate_points, due_date, blocked) · TaskStatus (team_id, category, sort_order, allowed_transitions)
     @ui     Kanban with a keyboard- and touch-capable drag library (dnd-kit); one column per TaskStatus of the team, ordered by sort_order
     @states loading · empty column ("No tasks") · error · no-access
     @note   Columns are the team's own statuses (TaskStatus.team_id, or the project type's); the order inside a column is Task.rank (fractional index string). A drop into a status not allowed from the current one is refused
             with the reason. Moving into a BLOCKED-category status asks for blocked_reason. Moving into DONE sets completed_at.
             The board has no archived layout: ?archived=1 forces the list (archived tasks are never on a board).
     @data   Card REPEAT icon next to the key: original = Task.has_recurrence, copy = Task.recurring_template_task_id (TaskRepeatMarker, same as the list rows).
     @gap    Card TYPE icon is drawn here but the built board card (app/src/pages/tasks) does not render it yet; the list rows do.
     ===================================================================================================================== */
  function board() {
    const cols = [["Backlog", "BACKLOG"], ["Todo", "TODO"], ["In progress", "IN_PROGRESS"], ["In review", "IN_REVIEW"], ["Done", "DONE"]];
    return '<div class="a-page">' + head("Web · Board", "Active cycle 14 · Nov 3 – Nov 16", sel("All assignees", "users") + btn("New task", "plus", "primary")) +
      '<div class="kb" style="display:flex;gap:12px;overflow-x:auto;align-items:flex-start;padding-bottom:6px">' + cols.map((c) => {
        const rows = T.filter((r) => r[2] === c[1] && /^(WEB|DES)/.test(r[0]));
        return '<div class="kcol"><div class="kcol-h"><div class="t">' + glyph(c[1]) + " " + c[0] + ' <span class="count">' + rows.length + '</span></div><div class="m"><span>' + rows.reduce((s, r) => s + r[9], 0) + ' pts</span></div></div><div class="kcol-b">' +
          (rows.length ? rows.map((r) => '<div class="kcard"><div class="co" style="display:flex;align-items:center;gap:6px">' + r[0] + " " + pr(r[4]) + ty(r[10], 13) + (r[11] ? rp(r[11]) : "") + '</div><div class="n">' + r[1] + '</div><div style="display:flex;gap:6px;align-items:center;margin-top:8px">' + r[5].map((l) => lbl(l[0], l[1])).join("") + '<span style="flex:1"></span><span class="muted">' + r[9] + " pts</span>" + av(r[7]) + "</div></div>").join("") : '<div class="sub-note" style="padding:8px">No tasks</div>') + "</div></div>";
      }).join("") + "</div>" +
      dm(["Task · status_id, rank, priority, assignees (TaskAssignee), estimate_points, blocked", "TaskStatus · team_id, category, sort_order, allowed_transitions", "Cycle · number, status, starts_at, ends_at"], []) + "</div>";
  }

  /* =====================================================================================================================
     BACKLOG & TRIAGE (spec §4)
     @route  /tasks/teams/:teamSlug/backlog?triage=1
     @perm   VIEW tasks.tasks.read · prioritize/assign tasks.tasks.update / assign · bulk tasks.bulk.execute
     @api    GET /tasks?team_id=&status_category=BACKLOG&cycle_id=null · POST /tasks/bulk {task_ids, patch}
     @mcp    tasks_tasks_update · tasks_bulk_execute
     @data   Task (status_id of category BACKLOG, cycle_id null, priority, estimate_points, rank) · Task.ticket_links (TicketTaskLink, 13) · TaskType
     @ui     Grouped list, multi-select with a bulk action bar, Popover+Command pickers
     @states loading · empty ("Backlog is clear") · error · no-access
     @note   TRIAGE is not a separate table: it is the BACKLOG-category tasks that have no assignee and no priority (priority NONE), shown on top. Tasks converted from support tickets (13) and customer-approved
             requests (07) arrive here with their TaskLink and keep bidirectional status sync. Bulk edits are one request, one audit event per task.
     ===================================================================================================================== */
  function backlog() {
    const inbox = [["WEB-160", "Customer asks for CSV export of invoices", "From ticket TCK-2041 · Acme Corp"], ["MOB-95", "App crashes on iOS 17.2 when offline", "From ticket TCK-2038 · Northwind"]];
    return '<div class="tk">' + bar2("Web · Backlog <span class='badge'>14</span>", '<button class="btn sm">' + I("filter", 13) + " Filter</button>" + btn("Plan into cycle", "plus", "sm")) +
      '<div class="tk-list"><div class="tk-grp"><div class="tk-grp-h">' + I("inbox", 14) + "<b>Triage</b><span class='n'>" + inbox.length + "</span><span class='muted' style='margin-left:8px'>no assignee, no priority</span></div>" +
      inbox.map((r) => '<div class="tk-row">' + pr("NONE") + '<span class="id">' + r[0] + "</span>" + glyph("BACKLOG") + '<span class="t">' + r[1] + '</span><span class="proj">' + I("support", 12) + r[2] + '</span><button class="btn sm">Accept</button><button class="btn sm">Decline</button></div>').join("") + "</div>" +
      group("BACKLOG", T.filter((r) => r[2] === "BACKLOG"), "") + "</div>" +
      '<div style="padding:16px 20px">' + dm(["Task · status category BACKLOG, cycle_id, priority, assignees (TaskAssignee), rank", "TicketTaskLink (13) · task_id, ticket_id (bidirectional sync)", "TaskType · name, template"], []) + "</div></div>";
  }

  /* =====================================================================================================================
     TASK DETAIL (spec §3, §7–8, §13)
     @route  /tasks/:taskKey (side peek from lists, full page by direct link) e.g. /tasks/WEB-142
     @perm   VIEW tasks.tasks.read · edit tasks.tasks.update · assign tasks.tasks.assign · archive/restore tasks.tasks.archive · repeat tasks.tasks.update + tasks.tasks.create · delete tasks.tasks.delete* · INTERNAL comments tasks.comments.internal.read
     @api    GET /tasks/:key · PATCH /tasks/:id · POST /tasks/:id/comments {body, visibility} · POST /tasks/:id/checklist · POST /tasks/:id/links · POST /tasks/:id/attachments (multipart file) · POST /tasks/:id/archive|restore
             · GET/PUT/DELETE /tasks/:id/recurrence · GET /task-types
     @mcp    tasks_tasks_get · tasks_tasks_update · tasks_tasks_assign · tasks_tasks_archive · tasks_tasks_restore · tasks_recurrence_get|set|stop · tasks_types_list
     @data   Task (all columns) · TaskAssignee · TaskLabelAssignment · TaskDependency · TaskChecklistItem · TaskComment · TaskAttachment (document_id, 17) · TaskLink · TaskStatusHistory · TaskWatcher · TimeEntry (18, read-only)
     @ui     Two-column page: title + Markdown description + sub-tasks + checklist + activity on the left, property panel on the right (shadcn Select/Popover+Command for every picker)
     @states loading · not found · error · no-access
     @audit  field changes, status transitions (TaskStatusHistory), comments, link/dependency changes, visibility changes
     @note   Sub-tasks are Tasks with parent_task_id. Acceptance criteria are Json (a checklist the reviewer ticks). Customer-visible tasks and CUSTOMER_VISIBLE comments surface in the portal (07); a visible comment is
             clearly marked in the composer so nobody posts internal text by accident. actual_hours is read-only (sum of TimeEntry, 18). Discussion can open a contextual conversation in 12, but the task thread stays the record.
             Archived task: header badge "Archived" + a notice with Restore (see the `archived` screen); every field is read-only until restored. Copy made by a repeat rule: header "· ⟳ Repeat of WEB-158" (see `repeat`).
     ===================================================================================================================== */
  function detail() {
    const prop = (k, v) => '<div class="kvr"><span>' + k + "</span><b>" + v + "</b></div>";
    /* TYPE property
       @perm   VIEW tasks.tasks.read · change tasks.tasks.update
       @api    GET /task-types (picker items, archived types hidden unless current) · PATCH /tasks/:id {type_id: uuid | null}
       @mcp    tasks_types_list · tasks_tasks_update {type_id}
       @data   Task.type_id → TaskType (name, icon, color, archived_at)
       @ui     Popover + Command picker (TypePicker): search "Set type…", items with TaskTypeIcon, a "No type" item (null)
       @states loading types · archived type still shown when it is the current value · error toast + rollback (optimistic)
       @audit  task.updated (metadata before/after type_id)
       @note   An unknown or archived type_id is refused (400 task_type_not_found). Changing the type here does NOT re-apply TaskType.template (templates apply on create only). */
    const typeProp = '<span style="display:inline-flex;align-items:center;gap:6px">' + ty("feature") + " Feature</span>";
    /* REPEAT property (TaskRepeatProp) — opens the Repeat dialog (`repeat` screen)
       @perm   VIEW tasks.tasks.read · set/stop tasks.tasks.update AND tasks.tasks.create (copies are new tasks); disabled while the task is archived
       @api    GET /tasks/:id/recurrence → {task_id, template, rule|null, summary, status, active, generated, copies, next_occurrences[], last_run_at, last_run_status, last_error}
       @mcp    tasks_recurrence_get
       @data   ScheduledJob (20; module TASKS, key tasks.recurrence.<task id>) · Task.recurring_template_task_id
       @states loading "…" · none: "Set repeat" (can edit) / "Does not repeat" (read-only) · active: summary + "Next copy Mon 16 Nov at 08:00" · ended: "Ended" · last run FAILED: error line in danger tone
               · copy: "Copy of WEB-158" link above the rule (the rule is edited on the original) · copy whose rule was stopped: "No longer repeats" */
    const repeatProp = '<span style="display:inline-flex;align-items:center;gap:6px">' + rp("copy") + ' <a class="muted" href="#tasks/repeat">Set repeat</a></span>';
    return '<div class="a-page">' +
      '<div class="a-head"><div><h1>Rebuild pricing page hero with new brand system</h1><p>WEB-142 · created by Anna Meyer Nov 3 · ' + E("Feature") + '</p></div><div class="acts">' + btn("Watch", "bell") + btn("Link", "link") + btn("Edit", "edit", "primary") + "</div></div>" +
      '<div class="g2" style="grid-template-columns:1.6fr 1fr;align-items:start"><div>' +
      cd("<b>Description</b>", "<p>Replace the hero on <b>/pricing</b> with the new brand system: updated headline scale, the three plan cards and the annual toggle. Must pass the accessibility checklist.</p>") +
      '<div style="height:12px"></div>' +
      cd("<b>Sub-tasks</b><span class='r muted'>parent_task_id · 2 of 4</span>", [["WEB-143", "Update headline scale tokens", "DONE"], ["WEB-144", "Plan cards component", "IN_PROGRESS"], ["WEB-145", "Annual toggle", "TODO"], ["WEB-146", "Accessibility pass", "TODO"]].map((r) => '<div class="rowx">' + glyph(r[2]) + '<div class="grow"><b>' + r[1] + "</b><small>" + r[0] + "</small></div></div>").join(""), 1) +
      '<div style="height:12px"></div>' +
      cd("<b>Checklist</b><span class='r muted'>TaskChecklistItem</span>", [["Design tokens merged", 1], ["Responsive at 360 px", 1], ["Dark mode checked", 0], ["Lighthouse score ≥ 90", 0]].map((r) => '<div class="rowx">' + cb(r[1]) + '<div class="grow">' + r[0] + "</div></div>").join(""), 1) +
      '<div style="height:12px"></div>' +
      cd("<b>Activity</b><span class='r muted'>comments · TaskStatusHistory</span>", '<div class="tl"><div class="ev"><b>Marco Silva moved to In progress</b><small>Nov 8 · was Todo for 2 days</small></div><div class="ev"><b>Anna Meyer commented</b> ' + E("INTERNAL") + "<small>Nov 7 · “Use the new gradient only on the plan cards.”</small></div><div class=\"ev\"><b>Lena Kovac (customer) commented</b> " + E("CUSTOMER_VISIBLE", "blue") + "<small>Nov 6 · “Can we keep the monthly price visible by default?”</small></div></div>" +
      '<div class="rowx" style="margin-top:8px"><div class="grow muted">Write a comment…</div>' + sel("Internal", "lock") + btn("Comment", "", "primary") + "</div>") +
      "</div><div>" +
      cd("<b>Properties</b>", prop("Status", glyph("IN_PROGRESS") + " In progress") + prop("Priority", pr("HIGH") + " High") + prop("Assignee", wh("MS")) + prop("Also assigned", av("AM")) + prop("Reporter", "Anna Meyer") + prop("Labels", lbl("Frontend", "blue")) + prop("Type", typeProp) + prop("Estimate", "3 points · 6 h") + prop("Actual", "4.5 h " + muted("from time (18)")) + prop("Start", "Nov 8") + prop("Due", "Nov 14") + prop("Repeat", repeatProp) + prop("Cycle", "Cycle 14") + prop("Release", "2026.11 website") + prop("Customer visible", sw(1))) +
      '<div style="height:12px"></div>' +
      cd("<b>Project & links</b>", prop("Project", "Acme Rebrand Website " + muted("(05)")) + prop("Milestone", "Launch · Nov 28") + prop("Workstream", "Website build") + prop("Blocked by", "WEB-139 " + muted("BLOCKS")) + prop("Ticket", "TCK-2041 " + muted("(13)")) + prop("Deal", "Acme redesign " + muted("(02)")) + prop("Attachments", "2 documents " + muted("(17)"))) +
      '<div style="height:12px"></div>' +
      cd("<b>Dependencies</b><span class='r'>" + btn("Add", "plus", "sm") + "</span>", '<div class="rowx"><div class="grow"><b>Blocked by WEB-139</b><small>' + E("BLOCKS") + ' · Stripe webhook retries</small></div>' + glyph("IN_REVIEW") + '</div><div class="rowx"><div class="grow"><b>Related to WEB-120</b><small>' + E("RELATED") + ' · Migrate analytics events</small></div>' + glyph("BACKLOG") + "</div>", 1) +
      '<div style="height:12px"></div>' +
      cd("<b>Time</b><span class='r muted'>TimeEntry (18)</span>", '<div class="rowx"><div class="grow"><b>Marco Silva</b><small>Nov 10 · hero layout</small></div><span>2.5 h</span></div><div class="rowx"><div class="grow"><b>Marco Silva</b><small>Nov 11 · plan cards</small></div><span>2.0 h</span></div>' + '<div class="rowx"><div class="grow"><b>Total 4.5 h</b><small>of 6 h estimated</small></div>' + btn("Start timer", "time", "sm") + "</div>", 1) +
      '<div style="height:12px"></div>' +
      cd("<b>Watchers</b><span class='r'>" + btn("Add", "plus", "sm") + "</span>", '<div class="rowx">' + av("MS") + av("AM") + av("JK") + "</div>", 1) +
      '<div style="height:12px"></div>' +
      cd("<b>AI</b><span class='r muted'>suggestions, never applied automatically</span>", '<div class="rowx"><div class="grow"><b>Suggest sub-tasks</b><small>From the description</small></div>' + btn("Generate", "sparkles", "sm") + '</div><div class="rowx"><div class="grow"><b>Estimate effort</b><small>Based on 12 similar tasks</small></div>' + btn("Suggest", "sparkles", "sm") + "</div>", 1) +
      '<div style="height:12px"></div>' +
      cd("<b>History</b><span class='r muted'>audit_events</span>", '<div class="tl"><div class="ev"><b>Due date changed Nov 12 → Nov 14</b><small>Anna Meyer · Nov 9</small></div><div class="ev"><b>Estimate set to 3 points</b><small>Marco Silva · Nov 8</small></div><div class="ev"><b>Task created</b><small>Anna Meyer · Nov 3</small></div></div>') +
      "</div></div>" +
      dm(["Task · all columns (see the property panel)", "TaskAssignee · TaskLabelAssignment · TaskDependency (type BLOCKS | RELATED | DUPLICATE_OF) · TaskChecklistItem · TaskWatcher", "TaskComment · visibility, mentions, reactions, parent_comment_id · TaskAttachment (document_id) · TaskLink (entity_type, entity_id, relation) · TaskStatusHistory", "Read-only: TimeEntry (18), Project/ProjectMilestone (05), Ticket (13)"], []) + "</div>";
  }

  /* =====================================================================================================================
     CYCLES (spec §4)
     @route  /tasks/teams/:teamSlug/cycles · /tasks/teams/:teamSlug/cycles/:number
     @perm   VIEW tasks.tasks.read · create/complete tasks.cycles.manage
     @api    GET /cycles?team_id= · POST /cycles · POST /cycles/:id/complete {carry_over: "next"|"backlog"}
     @mcp    tasks_cycles_manage
     @data   Cycle (number, name, goal, status, starts_at, ends_at, completed_at, team_id, project_id) · Task (cycle_id, estimate_points, status category) · TaskStatusHistory (burndown, scope change)
     @ui     Card, Progress, burndown chart, Table
     @states loading · empty ("No cycles yet") · error · no-access
     @audit  cycle created, started, completed; tasks carried over
     @note   A cycle is scoped to a team and/or a project. Completing a cycle asks what to do with unfinished tasks (carry over to the next cycle or move to the backlog); both are single-request bulk updates. Burndown and
             scope change are computed from TaskStatusHistory and Task.cycle_id changes, not stored separately. Velocity = completed points of the last N cycles.
     ===================================================================================================================== */
  function cycles() {
    return '<div class="a-page">' + head("Web · Cycles", "Two-week cycles with carry-over.", btn("New cycle", "plus", "primary")) +
      '<div class="mini-stats">' + stat("Cycle 14", "ACTIVE", "Nov 3 – Nov 16") + stat("Scope", "42 pts", "+5 added") + stat("Completed", "26 pts", "62%") + stat("Days left", 5, "of 14") + stat("Velocity", "38", "avg last 4 cycles") + "</div>" +
      '<div class="g2">' + cd("<b>Burndown</b><span class='r muted'>from TaskStatusHistory</span>", '<svg viewBox="0 0 300 110" width="100%" height="110" style="display:block"><path d="M5 10 L295 100" stroke="var(--hairline-strong)" stroke-width="1" stroke-dasharray="4 3" fill="none"/><path d="M5 10 L50 22 L95 30 L140 44 L185 52 L230 60" stroke="var(--blue)" stroke-width="2" fill="none"/></svg><div class="sub-note">Ideal line dashed. Scope added on Nov 6 (+5 pts).</div>') +
      cd("<b>Cycles</b><span class='r muted'>Cycle</span>", [["Cycle 14", "ACTIVE", "Nov 3 – Nov 16", 62], ["Cycle 15", "PLANNED", "Nov 17 – Nov 30", 0], ["Cycle 13", "COMPLETED", "Oct 20 – Nov 2", 100], ["Cycle 12", "COMPLETED", "Oct 6 – Oct 19", 92]].map((r) => '<div class="rowx"><div class="grow"><b>' + r[0] + "</b><small>" + r[2] + "</small></div>" + E(r[1], r[1] === "ACTIVE" ? "green" : r[1] === "PLANNED" ? "blue" : "") + bar(r[3]) + "</div>").join(""), 1) + "</div>" +
      '<div style="height:12px"></div>' + callout("flag", "<b>Complete cycle 14?</b> 6 tasks are not done. Choose to carry them over to cycle 15 or move them back to the backlog.", "warn") +
      dm(["Cycle · number, goal, status, starts_at, ends_at, completed_at, team_id, project_id", "Task · cycle_id, estimate_points · TaskStatusHistory (burndown)"], []) + "</div>";
  }

  /* =====================================================================================================================
     RELEASES (spec §9)
     @route  /tasks/releases · /tasks/releases/:releaseId
     @perm   VIEW tasks.tasks.read · create/edit/publish tasks.releases.manage
     @api    GET /releases · POST /releases · POST /releases/:id/deployments · POST /releases/:id/publish-notes
     @mcp    tasks_releases_manage
     @data   Release (name, version, status, target_date, released_at, notes, notes_document_id, customer_visible, affected_company_ids, milestone_id) · ReleaseDeployment (environment, status, url, deployed_at) · Task (release_id)
     @ui     Card, Table, Badge, Progress
     @states loading · empty · error · no-access
     @audit  release created, status changed, deployment recorded, notes published
     @note   Release notes are generated from the included tasks (AI draft, human edit) and stored as a Document (notes_document_id, 17); customer_visible ones can be published to the portal and the support knowledge base.
             affected_company_ids are CRM companies (02) derived from linked tickets (13) and are ids only. A Release may map to a ProjectMilestone (05) through milestone_id.
     ===================================================================================================================== */
  function releases() {
    return '<div class="a-page">' + head("Releases", "What ships, where and when.", btn("New release", "plus", "primary")) +
      tbl(["Release", "Version", "Status", "Target", ">Tasks", "Progress", "Environments", "Customer visible"], [[ink("Website 2026.11"), "2026.11", E("IN_PROGRESS", "blue"), "Nov 28", "18", bar(61), E("STAGING · SUCCEEDED", "green") + " " + E("PRODUCTION · PENDING"), sw(1)], [ink("Mobile 2.0"), "2.0.0", E("PLANNED"), "Dec 12", "34", bar(41), E("STAGING · IN PROGRESS", "blue"), sw(1)], [ink("Billing migration"), "1.4.0", E("RELEASED", "green"), "Nov 5", "9", bar(100), E("PRODUCTION · SUCCEEDED", "green"), sw(0)], [ink("Hotfix 2026.10.2"), "2026.10.2", E("CANCELLED"), "Oct 30", "2", bar(0), E("STAGING · ROLLED BACK", "red"), sw(0)]]) +
      '<div style="height:12px"></div>' + cd("<b>Website 2026.11 · release notes</b><span class='r'>" + btn("Generate with AI", "sparkles", "sm") + btn("Publish", "send", "sm") + "</span>", "<p><b>New</b> · Redesigned pricing page. <b>Fixed</b> · Stripe webhook retries. <b>Affects</b> 3 customers from linked tickets.</p><div class='sub-note'>Draft stored as a Document (17). Publishing to the portal needs release.customer_visible.</div>") +
      dm(["Release · name, version, status, target_date, released_at, notes_document_id, customer_visible, affected_company_ids, milestone_id", "ReleaseDeployment · environment, status, url, deployed_at", "Task · release_id"], []) + "</div>";
  }

  /* =====================================================================================================================
     WORKLOAD (spec §10)
     @route  /tasks/workload?team=&cycle=
     @perm   VIEW tasks.workload.read (scope-limited to the caller's teams)
     @api    GET /tasks/workload?team_id=&cycle_id=
     @data   Task (assignees via TaskAssignee, estimate_hours, estimate_points, due_date, blocked, status category) · Read-only: EmployeeCapacityPeriod (10) and ProjectAllocation (05) for capacity
     @states loading · empty · error · no-access
     @note   This is TASK distribution: open tasks, estimates, overdue and blocked per person. Capacity, availability and utilization belong to 10 and 18; planned project allocation belongs to 05. The bottleneck flags are
             computed (overdue and blocked counts), not stored.
     ===================================================================================================================== */
  function workload() {
    const R = [["MS", 9, 34, 2, 1, 118], ["AM", 7, 26, 1, 0, 92], ["JK", 6, 22, 0, 2, 81], ["SJ", 5, 18, 0, 0, 60], ["KL", 8, 30, 1, 0, 100]];
    return '<div class="a-page">' + head("Workload", "Open tasks and estimates per person.", sel("Cycle 14") + sel("Team: Web")) +
      tbl(["Person", ">Open", ">Estimate (h)", ">Overdue", ">Blocked", "Load vs capacity"], R.map((r) => [wh(r[0]), r[1], r[2], r[3] ? '<span class="badge red">' + r[3] + "</span>" : "0", r[4] ? '<span class="badge yellow">' + r[4] + "</span>" : "0", bar(Math.min(r[5], 100), r[5] > 100 ? "red" : "green") + (r[5] > 100 ? " " + muted(r[5] + "% of capacity") : "")])) +
      '<div class="sub-note" style="margin-top:8px">Marco Silva has 2 overdue tasks and is over capacity: reassign or move work. Capacity comes from 10, never edited here.</div>' +
      dm(["Task · assignees (TaskAssignee), estimate_hours, due_date, blocked", "Read-only: EmployeeCapacityPeriod (10) · ProjectAllocation (05)"], []) + "</div>";
  }

  /* =====================================================================================================================
     REPORTS (spec §11)
     @route  /tasks/reports?team=&from=&to=
     @perm   VIEW tasks.tasks.read (scope-limited); organization-wide totals need tasks.workload.read
     @api    GET /tasks/reports/{throughput|cycle-time|lead-time|estimates|completion}
     @data   TaskStatusHistory (changed_at, seconds_in_previous, to_category) · Task (completed_at, created_at, estimate_*, actual_hours) · Cycle
     @states loading · empty · error · no-access
     @note   Lead time = created_at to completed_at. Cycle time = first IN_PROGRESS to DONE, from TaskStatusHistory. Estimate vs actual needs time entries (18). All numbers are computed from history, never stored by hand.
     ===================================================================================================================== */
  function reports() {
    const wk = [14, 18, 12, 20, 16, 22, 19, 24];
    return '<div class="a-page">' + head("Reports", "How work flows through the team.", sel("Last 8 weeks") + sel("Team: Web")) +
      '<div class="mini-stats">' + stat("Completed", 124, "tasks") + stat("Lead time", "6.2 d", "median") + stat("Cycle time", "3.4 d", "median") + stat("Overdue", 7, "open", 1) + stat("Blocked", 4, "open", 1) + stat("Estimate accuracy", "86%", "actual vs estimate") + "</div>" +
      '<div class="g2">' + cd("<b>Throughput</b><span class='r muted'>tasks done per week</span>", '<div style="display:flex;align-items:flex-end;gap:8px;height:110px">' + wk.map((v) => '<span style="flex:1;background:var(--blue);border-radius:4px 4px 0 0;height:' + v * 4 + 'px" title="' + v + ' tasks"></span>').join("") + '</div><div class="sub-note">Weeks 38–45</div>') +
      cd("<b>Time in status</b><span class='r muted'>average days</span>", [["Todo", 2.1, "var(--mute)"], ["In progress", 3.4, "var(--yellow)"], ["In review", 1.2, "var(--purple)"], ["Blocked", 0.8, "var(--red)"]].map((r) => '<div class="bar-row"><span class="l">' + r[0] + '</span><span class="tr"><i style="width:' + r[1] * 22 + "%;background:" + r[2] + '"></i></span><span class="v">' + r[1] + " d</span></div>").join("")) + "</div>" +
      dm(["TaskStatusHistory · seconds_in_previous, to_category, changed_at", "Task · created_at, completed_at, estimate_hours, actual_hours", "Cycle · velocity"], []) + "</div>";
  }

  /* =====================================================================================================================
     SETUP (spec §3, §5; 06 workflow)
     @route  /tasks/settings?tab=statuses|types|labels
     @perm   tasks.workflows.manage (statuses and transitions) · types and labels need tasks.tasks.update on the organization scope
     @api    /task-statuses · /task-types · /task-labels CRUD
     @data   TaskStatus (team_id, project_type_id, category, sort_order, allowed_transitions, is_default) · TaskType (name, icon, color, template, is_default) · TaskLabel (parent_label_id)
     @audit  workflow changed · type or label created, archived
     @note   Workflows are per TEAM and/or PROJECT TYPE (05): a status with project_type_id applies only to projects of that type. Removing a status in use requires choosing a replacement; archived_at hides it from pickers but
             keeps history. Task type `template` holds default field values and a checklist applied on create.
     ===================================================================================================================== */
  function settings() {
    return '<div class="a-page">' + head("Task setup", "Workflows, task types and labels.", btn("New status", "plus", "primary")) +
      '<div class="tabset">' + tabs([["s", "Statuses"], ["t", "Types"], ["l", "Labels"]], "s") +
      pane("s", 1, tbl(["Status", "Category", "Scope", "Moves to", "Default", ""], [["Backlog", E("BACKLOG"), "All teams", "Todo", "Yes", more], ["Todo", E("TODO"), "All teams", "In progress, Backlog", "", more], ["In progress", E("IN_PROGRESS", "yellow"), "All teams", "In review, Blocked, Todo", "", more], ["In review", E("IN_REVIEW", "purple"), "Web, Mobile", "Done, In progress", "", more], ["Blocked", E("BLOCKED", "red"), "All teams", "In progress", "", more], ["Done", E("DONE", "blue"), "All teams", "In progress (reopen)", "", more], ["Canceled", E("CANCELLED"), "All teams", "Backlog", "", more]])) +
      /* Types tab — DEFAULT_TASK_TYPES seeded on first use (Task default, Bug, Feature, Improvement, Chore). icon = lucide name, color = theme token name. @api GET/POST /task-types · PATCH /task-types/:id · POST /task-types/:id/archive
         @note Archived types disappear from the Type picker and the Type filter but stay on tasks that use them. */
      pane("t", 0, tbl(["Type", "Icon", "Colour", "Default", "Template", ""], [[tyName("task"), tok("square-check"), tok("neutral"), "Yes", "—", more], [tyName("bug"), tok("bug"), tok("danger"), "", "Checklist: steps to reproduce, expected, actual", more], [tyName("feature"), tok("sparkles"), tok("violet"), "", "Acceptance criteria block", more], [tyName("improvement"), tok("trending-up"), tok("info"), "", "—", more], [tyName("chore"), tok("wrench"), tok("neutral"), "", "—", more]])) +
      pane("l", 0, tbl(["Label", "Colour", "Parent", ">Tasks", ""], [["Frontend", tok("blue"), "—", "42", more], ["Billing", tok("purple"), "—", "17", more], ["Bug", tok("red"), "—", "31", more], ["Tech debt", tok("yellow"), "—", "12", more]])) + "</div>" +
      dm(["TaskStatus · category, team_id, project_type_id, allowed_transitions, is_default, archived_at", "TaskType · template, is_default · TaskLabel · parent_label_id", "Team · task_key (the key prefix per team, e.g. WEB)"], []) + "</div>";
  }

  /* =====================================================================================================================
     FILTER BAR + SAVED VIEWS (spec §5, §6) — shared pattern, also exposed as UI.filters for other apps
     @impl Filters are a typed tree stored in SavedView.filters (Json): { and: [ {field, op, value}, { or: [...] } ] } so the same JSON drives the API query (GET /tasks?filter=<json>) and a saved view.
           Fields for TASK: status (TaskStatus, or category), priority (TaskPriority), assignee, reporter, team, project, workstream, milestone, cycle, release, label, type, due date, start date, created, completed,
           estimate, blocked, customer_visible, has parent, text search (Task.search_vector, full-text), custom field (02 §24–26), tag. Operators depend on the type: is / is not / is any of / contains / before / after / between /
           is empty / is not empty.
           Sorting = SavedView.sorting [{field, dir}], grouping = SavedView.grouping, columns = SavedView.columns, layout = SavedView.layout (list | table | kanban | timeline | calendar). visibility PERSONAL | TEAM | ORGANIZATION
           (TEAM needs team_id). Creating TEAM or ORGANIZATION views needs tasks.tasks.update at that scope. Each filter value picker is a shadcn Popover + Command (searchable, multi-select).
     ===================================================================================================================== */
  const chip = (f, o, v) => '<span class="fchip"><b>' + f + "</b><i>" + o + "</i><span>" + v + "</span>" + I("x", 12) + "</span>";
  const filterBar = (chips, extra) => '<div class="fbar"><div class="fchips">' + chips.map((c) => chip(c[0], c[1], c[2])).join("") + '<button class="btn sm ghost">' + I("plus", 13) + ' Add filter</button></div><div class="fright">' + (extra || "") + "</div></div>";
  window.UI.filters = { chip, filterBar };

  /* =====================================================================================================================
     ALL TASKS — table view with filters, columns, sorting, bulk actions (spec §5, §6, §12)
     @route  /tasks/all?view=<savedViewId>&filter=<json>&sort=&group=&q=
     @perm   VIEW tasks.tasks.read · bulk tasks.bulk.execute · delete tasks.tasks.delete* · export tasks.tasks.read + a data export permission
     @api    GET /tasks?filter=&sort=&group=&q=&cursor= · POST /tasks/bulk {task_ids|filter, patch|action} · GET/POST/PATCH /saved-views?entity_type=TASK
     @mcp    tasks_tasks_list (supports the same filter JSON) · tasks_bulk_execute
     @data   Task (all columns selectable) · SavedView (entity_type TASK, layout, visibility, team_id, filters, sorting, grouping, columns, search, is_default)
     @ui     Table with column chooser, filter bar (above), Popover+Command pickers, multi-select checkboxes with a sticky bulk action bar, shadcn DropdownMenu for row actions, "Save view" Dialog
     @states loading skeleton · empty ("No tasks match these filters" + clear filters) · error · no-access · partial results warning when a filter hits a restricted field
     @audit  bulk actions write one audit event per task plus a summary event with the filter used
     @note   Pagination is cursor-based and virtualized; "select all" selects by FILTER (the API re-evaluates it) not by loaded rows, and the bulk bar says how many tasks it will touch. Bulk actions: assign, change status
             (only transitions allowed for every selected task), set priority, add/remove label, set cycle, set release, move to project, set due date, archive, delete*. Full-text search is Task.search_vector.
     TYPE FILTER
       @api    GET /tasks?type_id=<uuid> (single value; URL param type_id) · items from GET /task-types (non-archived)
       @mcp    tasks_tasks_list {type_id} · tasks_types_list
       @ui     Filter menu → "Type" submenu (DropdownMenuSub) with TaskTypeIcon per item; active chip "Type · Bug" with ×. Display → Properties "Type" toggles the row icon (?hide=type).
     ARCHIVED TOGGLE
       @route  /tasks/all?archived=1 (Display menu switch "Archived tasks only") → the `archived` screen
       @note   archived is a display key (not a filter): it is kept in saved views' URL query but never sent as a filter chip.
     ===================================================================================================================== */
  function all() {
    const cols = ["Key", "Title", "Type", "Status", "Priority", "Assignee", "Project", "Cycle", "Estimate", "Due", "Labels"];
    /* Display popover (TaskDisplayMenu, shadcn Popover): grouping, ordering, "Show completed tasks" (?closed=1), "Archived tasks only" (?archived=1), Properties chips (priority, id, status, type, labels, project, due…) */
    const display = '<div class="pop" style="display:block;position:static;width:270px;margin:0 0 12px auto"><div class="pop-h">Display</div>' +
      '<div class="pi"><span class="pt">Show completed tasks</span>' + sw(0) + '</div><div class="pi"><span class="pt"><b>Archived tasks only</b><small>Opens the archived view · ?archived=1</small></span>' + sw(0) + "</div>" +
      '<div class="pop-sep"></div><div class="pop-h">Properties</div><div style="display:flex;flex-wrap:wrap;gap:6px;padding:4px 10px 8px">' + ["Priority", "ID", "Status", "Type", "Labels", "Project", "Due date", "Assignee"].map((x) => '<span class="seg on">' + x + "</span>").join("") + "</div></div>";
    return '<div class="a-page">' + head("All tasks", "Every task you can see across teams.", btn("Export", "file") + '<a class="btn" href="#tasks/archived">' + I("archive", 14) + "Archived</a>" + btn("New task", "plus", "primary")) +
      '<div class="toolbar">' + search("Search title, description, key") + sel("Table", "grid") + sel("Group: None") + sel("Sort: Due date ↑", "sort") + sel("Columns (11)", "settings") + sel("Display", "settings") + sel("Views: Overdue this week", "star") + "</div>" + display +
      filterBar([["Status category", "is any of", "Todo, In progress, In review"], ["Type", "is", TYPES.bug[0]], ["Assignee", "is", "Anyone"], ["Due date", "before", "Nov 30"], ["Customer visible", "is", "any"]], btn("Clear", "", "sm ghost") + btn("Save view", "plus", "sm")) +
      '<div class="bulk"><span class="cb on"></span><b>3 selected</b><span class="muted">the bulk bar appears when rows are selected</span><span style="flex:1"></span>' + sel("Assign to…", "users") + sel("Status…") + sel("Priority…") + sel("Label…", "tag") + sel("Cycle…") + btn("Archive", "archive", "sm") + btn("Delete", "x", "sm") + "</div>" +
      '<div class="panel" style="margin-top:0"><table>' + th([""].concat(cols)) + "<tbody>" + T.map((r, i) => "<tr><td>" + cb(i < 3) + "</td><td class='muted'>" + r[0] + "</td><td>" + ink(r[1]) + (r[11] ? " " + rp(r[11]) : "") + "</td><td>" + tyName(r[10]) + "</td><td>" + glyph(r[2]) + " " + r[3] + "</td><td>" + pr(r[4]) + " " + U.en(r[4]) + "</td><td>" + wh(r[7]) + "</td><td>" + r[6] + "</td><td>" + (r[2] === "BACKLOG" ? "—" : "Cycle 14") + "</td><td>" + r[9] + " pts</td><td>" + r[8] + "</td><td>" + r[5].map((l) => lbl(l[0], l[1])).join(" ") + "</td></tr>").join("") + "</tbody></table></div>" +
      '<div class="pager"><span class="muted">1–11 of 248</span><span style="flex:1"></span>' + btn("Previous", "", "sm") + btn("Next", "", "sm") + "</div>" +
      dm(["Task · every column is selectable and sortable · type_id (TaskType: name, icon, color) · recurring_template_task_id · archived_at", "SavedView · entity_type TASK, layout, visibility, team_id, filters, sorting, grouping, columns, search, is_default", "Task.search_vector · full-text index"], []) + "</div>";
  }

  /* =====================================================================================================================
     CREATE TASK — full page (and the quick-create dialog with the same fields, spec §3, §12)
     @route  /tasks/new?team=&project=&parent=&from=<entityType>:<id> · quick create = Dialog opened with "c" from any list
     @perm   tasks.tasks.create · assigning others tasks.tasks.assign · customer_visible requires the caller to see the project's customer-facing settings · attaching documents needs documents.documents.read on them
     @api    POST /tasks {team_id, project_id?, workstream_id?, milestone_id?, parent_task_id?, cycle_id?, release_id?, type_id, status_id?, title, description, priority, assignee_membership_id?, assignee_ids[], estimate_points?,
             estimate_hours?, start_date?, due_date?, label_ids[], acceptance_criteria?, customer_visible, checklist[], links[{entity_type, entity_id, relation}], attachment_document_ids[], watcher_ids[]}
     @mcp    tasks_tasks_create
     @data   Task · TaskAssignee · TaskLabelAssignment · TaskChecklistItem · TaskLink · TaskAttachment · TaskWatcher · TaskType.template (defaults) · Team.task_key (the new key is assigned on save)
     @ui     Form with sections, shadcn Select / Popover+Command / DatePicker / Textarea (Markdown editor with slash menu), file drop zone (uploads to 17), "Create more" toggle, Ctrl+Enter submits
     @states validation errors inline · saving · saved (toast with the new key and an Undo) · permission error on a field (that control is disabled with the reason) · draft restored from local storage
     @audit  task created (with source record if created from CRM, ticket, change request or checklist)
     @note   Choosing a TASK TYPE applies TaskType.template (default field values and a starter checklist) but never overwrites fields the user already filled. Status defaults to the team's default TaskStatus. Project
             changes the available workstreams, milestones and cycles. "Create from record" prefills title and link from the source (a CRM deal, a ticket, a change request, a contract obligation, a project checklist item).
             The new key (WEB-152) is assigned by the API in one transaction; the client never invents numbers. Drafts survive a reload.
     ===================================================================================================================== */
  function create() {
    const f = (l, h, hint) => '<div class="fld"><label>' + l + "</label>" + h + (hint ? '<div class="sub-note">' + hint + "</div>" : "") + "</div>";
    const box = (t) => '<div class="input-fake">' + t + "</div>";
    return '<div class="a-page">' + head("New task", "Create a task in Web. The key is assigned when you save.", btn("Cancel") + btn("Create task", "plus", "primary")) +
      '<div class="g2" style="grid-template-columns:1.7fr 1fr;align-items:start"><div>' +
      /* TYPE PICKER (TypePicker; also a pill in the quick-create dialog next to Priority)
         @perm   tasks.tasks.create
         @api    GET /task-types · POST /tasks {type_id: uuid | null} (omitted = the organization's default type; null = "No type")
         @mcp    tasks_types_list · tasks_tasks_create {type_id}
         @data   TaskType (name, icon, color, is_default, template, archived_at)
         @ui     Popover + Command: search "Set type…", items with TaskTypeIcon, "No type" item; preselects the is_default type once the types load
         @states loading types · archived/unknown id refused (400 task_type_not_found "Task type not found or archived") */
      cd("<b>What needs doing</b>", f("Type", '<div style="display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap"><div class="sel" style="width:200px">' + ty("task") + "<span>Task</span>" + I("down", 14) + "</div>" +
          '<div class="pop" style="display:block;position:static;width:220px"><div class="pi muted" style="border-bottom:1px solid var(--hairline-soft)">' + I("search", 13) + '<span class="pt">Set type…</span></div><div class="pi muted"><span class="pt">No type</span></div>' +
          ["task", "bug", "feature", "improvement", "chore"].map((s) => '<div class="pi">' + ty(s) + '<span class="pt">' + TYPES[s][0] + "</span>" + (s === "task" ? I("check", 13) : "") + "</div>").join("") + "</div></div>",
          "Starts on the default type (Task). Choosing a type applies its template (default values and a starter checklist) on create.") + f("Title", box("Short, specific summary")) + f("Description", '<div class="editor"><div class="ed-bar">' + ["B", "I", "H", "•", "1.", "</>", "Link", "/"].map((x) => "<span>" + x + "</span>").join("") + '</div><div class="ed-body">Markdown. Type “/” for blocks, “@” to mention a person, “#” to link a task.</div></div>') +
        f("Acceptance criteria", box("Add criteria the reviewer will tick") + '<div class="sub-note">Stored as a checklist in Task.acceptance_criteria.</div>')) +
      '<div style="height:12px"></div>' +
      cd("<b>Checklist</b><span class='r'>" + btn("Add item", "plus", "sm") + "</span>", [["Steps to reproduce", 0], ["Expected result", 0], ["Actual result", 0]].map((r) => '<div class="rowx">' + cb(0) + '<div class="grow">' + r[0] + "</div>" + more + "</div>").join(""), 1) +
      '<div style="height:12px"></div>' +
      cd("<b>Attachments & links</b>", '<div class="drop">' + I("clip", 16) + " Drop files or choose from Documents (17)</div>" + f("Link a record", sel("Add link…", "link"), "Relations: relates to, caused by, blocks, from ticket, from deal, from change request, from contract obligation (TaskLink.relation).") + f("Dependencies", sel("Blocked by / blocks / duplicate of…", "link"), "TaskDependency: BLOCKS, RELATED, DUPLICATE_OF. The API rejects cycles.")) +
      "</div><div>" +
      cd("<b>Properties</b>", f("Team", sel("Web · WEB", "users")) + f("Status", sel("Todo")) + f("Priority", sel("No priority")) + f("Assignee", sel("Unassigned", "users")) + f("Additional assignees", sel("Add people…", "users")) + f("Labels", sel("Add labels…", "tag")) + f("Estimate", '<div class="rowx" style="gap:8px;padding:0">' + box("Points") + box("Hours") + "</div>") + f("Start date", sel("Pick a date", "calendar")) + f("Due date", sel("Pick a date", "calendar"))) +
      '<div style="height:12px"></div>' +
      cd("<b>Planning</b>", f("Project", sel("No project", "folder")) + f("Workstream", sel("—")) + f("Milestone", sel("—", "flag")) + f("Cycle", sel("Cycle 14 · active")) + f("Release", sel("—")) + f("Parent task", sel("—", "link"))) +
      '<div style="height:12px"></div>' +
      cd("<b>Visibility & people</b>", '<div class="rowx"><div class="grow"><b>Customer visible</b><small>Shows in the customer portal (07). Off by default.</small></div>' + sw(0) + "</div>" + f("Watchers", sel("Add watchers…", "bell"), "The reporter and assignees watch automatically.")) +
      '<div style="height:12px"></div><div class="rowx"><div class="grow"><b>Create more</b><small>Keep the dialog open and reuse team, project, cycle</small></div>' + sw(0) + "</div>" +
      "</div></div>" +
      dm(["Task · every column written on create", "TaskType · template (applied defaults) · TaskAssignee · TaskLabelAssignment · TaskChecklistItem · TaskLink · TaskAttachment (document_id) · TaskWatcher · TaskDependency", "Team · task_key (the key prefix) · TaskStatus · is_default"], []) + "</div>";
  }

  /* =====================================================================================================================
     TASK TIMELINE / CALENDAR (spec §5)
     @route  /tasks/teams/:teamSlug/timeline · /tasks/teams/:teamSlug/calendar
     @perm   VIEW tasks.tasks.read · drag to reschedule tasks.tasks.update
     @api    GET /tasks?filter=&from=&to= · PATCH /tasks/:id {start_date, due_date}
     @data   Task (start_date, due_date, status category, assignee, parent_task_id) · TaskDependency (arrows) · CalendarEvent (19, read-only, shown on the calendar layout only)
     @states loading · empty · error · no-access
     @note   Tasks without dates are listed in an "Unscheduled" tray. Dragging a task that blocks others warns about the tasks it pushes. Calendar events from 19 are shown read-only; they are never tasks.
     ===================================================================================================================== */
  function timeline() {
    const rows = [["WEB-142 Pricing hero", 5, 38, "var(--yellow)"], ["WEB-144 Plan cards", 12, 30, "var(--yellow)"], ["WEB-151 Approval flow", 25, 62, "var(--red)"], ["WEB-148 VAT validation", 40, 58, "var(--mute)"], ["DES-33 Illustrations", 55, 90, "var(--mute)"]];
    return '<div class="a-page">' + head("Web · Timeline", "Task start and due dates with dependencies.", sel("Timeline", "calendar") + sel("Month")) +
      filterBar([["Cycle", "is", "14"], ["Status category", "is not", "Done"]]) +
      '<div class="gantt"><div class="g-head" style="grid-template-columns:220px repeat(4,1fr)"><span class="g-l"></span><span>Nov 3</span><span>Nov 10</span><span>Nov 17</span><span>Nov 24</span></div>' + rows.map((r) => '<div class="g-row"><span class="g-l">' + r[0] + '</span><div class="g-track"><i class="g-bar" style="left:' + r[1] + "%;width:" + (r[2] - r[1]) + "%;background:" + r[3] + ';opacity:.35;border-color:' + r[3] + '"></i></div></div>').join("") + "</div>" +
      '<div class="sub-note" style="margin-top:8px">Unscheduled (3): MOB-92 · WEB-120 · WEB-117. Drag a task onto the timeline to give it dates.</div>' +
      dm(["Task · start_date, due_date, parent_task_id", "TaskDependency · type BLOCKS (arrows)", "Read-only: CalendarEvent (19)"], []) + "</div>";
  }

  /* =====================================================================================================================
     ARCHIVED TASKS — archived-only view + Restore (row menu, bulk bar, task detail notice)
     @route  /tasks/all?archived=1 (Display → "Archived tasks only"; the header pill "Archived ×" leaves the view). List layout only: ?layout=board is ignored while archived=1.
     @perm   VIEW tasks.tasks.read · restore / archive tasks.tasks.archive · bulk tasks.bulk.execute (each task is still checked for tasks.tasks.archive) · delete tasks.tasks.delete*
     @api    GET /tasks?archived=true&<filters> (archived tasks only; filters, search, sort and paging as on /tasks/all) · POST /tasks/:id/restore · POST /tasks/:id/archive · POST /tasks/bulk {task_ids, action: "restore"}
     @mcp    tasks_tasks_list {archived: true} · tasks_tasks_restore · tasks_tasks_archive · tasks_bulk_execute {action: "restore"}
     @data   Task.archived_at (null = active) · same row fields as the list (type, recurring_template_task_id, labels, assignees)
     @ui     Header pill (Badge + ghost × button), task rows with a DropdownMenu ("Copy link", "Restore", separator, "Delete…"), sticky bulk bar with Restore (no confirmation) instead of Archive, Alert-style notice on the detail
     @states loading · empty "No archived tasks" · empty-filtered "No tasks match these filters" + Clear filters · error · no-access · partial bulk failure (toast "n could not be restored", refused rows come back)
     @audit  task.restored (one per task) · task.archived · bulk: task.restored per task + task.bulk_updated {action: "restore", updated, failed}
     @note   Restore is optimistic: the row leaves the archived list at once and the detail drops the Archived state; active lists refresh on settle. An archived task is read-only (all pickers disabled) and its repeat
             rule creates no copies while it is archived (the job skips; "Restore the task before repeating it" = 400 task_archived when setting a rule). Events: tasks.task.archived / tasks.task.restored.
     ===================================================================================================================== */
  function archived() {
    const A = [
      ["WEB-104", "Old landing page A/B test", "DONE", "Done", "LOW", [["Frontend", "blue"]], "Acme Rebrand Website", "MS", "Sep 30", 2, "feature", null, "Oct 14"],
      ["WEB-163", "Weekly dependency update review", "DONE", "Done", "MEDIUM", [["Tech debt", "yellow"]], "Acme Rebrand Website", "JK", "Nov 2", 1, "chore", "copy", "Nov 6"],
      ["MOB-60", "Legacy push provider cleanup", "CANCELLED", "Canceled", "NONE", [], "Mobile App v2", "JK", "—", 3, "chore", null, "Oct 2"],
      ["DES-21", "Moodboard for Q3 campaign", "TODO", "Todo", "LOW", [["Design", "yellow"]], "Brand Strategy Sprint", "SJ", "—", 2, "task", null, "Sep 12"],
    ];
    /* Row actions (TaskActionsMenu): Copy link · Restore (only when archived_at is set and the caller has tasks.tasks.archive) · Delete… (tasks.tasks.delete, confirmation) */
    const menu = '<div class="pop" style="display:block;position:absolute;right:20px;top:40px;width:200px;z-index:5"><div class="pi">' + I("link", 14) + '<span class="pt">Copy link</span></div><div class="pi">' + I("archive", 14) + '<span class="pt"><b>Restore</b><small>tasks.tasks.archive · task.restored</small></span></div><div class="pop-sep"></div><div class="pi" style="color:var(--red)">' + I("x", 14) + '<span class="pt">Delete…</span></div></div>';
    const row = (r, i) => '<div class="tk-row' + (i === 0 ? " sel" : "") + '" style="position:relative">' + cb(i < 2) + pr(r[4]) + '<span class="id">' + r[0] + "</span>" + glyph(r[2]) + ty(r[10]) + (r[11] ? rp(r[11]) : "") + '<span class="t">' + r[1] + '</span><span class="lbls">' + r[5].map((l) => lbl(l[0], l[1])).join("") + '</span><span class="proj">' + I("archive", 12) + "Archived " + r[12] + "</span>" + av(r[7]) + '<button class="btn ghost sm icon">' + I("more", 15) + "</button>" + (i === 0 ? menu : "") + "</div>";
    return '<div class="tk">' + bar2('Tasks <span class="badge" style="display:inline-flex;align-items:center;gap:4px">' + I("archive", 12) + ' Archived <a href="#tasks/all" title="Leave the archived view">' + I("x", 11) + "</a></span>", '<span class="seg on">List</span><span class="seg" title="Board is not available for archived tasks" style="opacity:.5">Board</span><button class="btn sm">' + I("filter", 13) + ' Filter</button><button class="btn sm">' + I("settings", 13) + " Display</button>") +
      '<div style="padding:8px 20px;border-bottom:1px solid var(--hairline)">' + window.UI.filters.filterBar([["Type", "is", "Chore"]], btn("Clear filters", "", "sm ghost")) + "</div>" +
      '<div class="tk-list"><div class="tk-grp"><div class="tk-grp-h">' + I("archive", 14) + "<b>Archived</b><span class='n'>" + A.length + "</span></div>" + A.map(row).join("") + "</div></div>" +
      '<div class="bulk" style="margin:12px 20px 0"><span class="cb on"></span><b>2 selected</b><span class="muted">archived view: Restore replaces Archive</span><span style="flex:1"></span>' + sel("Assign…", "users") + btn("Restore", "archive", "sm") + btn("Delete", "x", "sm") + "</div>" +
      '<div style="padding:16px 20px"><div class="sub-note" style="margin-bottom:6px">Task detail of an archived task (header + notice):</div>' +
      /* Archived notice on the task detail (full page and side sheet)
         @perm Restore button needs tasks.tasks.archive (hidden otherwise) · @api POST /tasks/:id/restore · @mcp tasks_tasks_restore · @audit task.restored
         @ui   warning-toned Alert (border warning/40, bg warning-soft) with an outline "Restore" Button; header Badge "Archived" (warning) next to the key */
      cd("", '<div class="rowx" style="padding:0 0 8px"><span class="muted">WEB-104</span>' + E("Archived", "yellow") + '<span style="flex:1"></span>' + more + "</div>" +
        callout("archive", '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><span style="flex:1;min-width:200px">Archived Oct 14. It is hidden from lists and boards and cannot be edited.</span>' + btn("Restore", "archive", "sm") + "</div>", "warn") +
        '<h3 style="margin:10px 0 0;color:var(--ink)">Old landing page A/B test</h3>') +
      '<div style="height:12px"></div>' + dm(["Task · archived_at (null = active), type_id, recurring_template_task_id", "AuditEvent · task.restored, task.archived, task.bulk_updated"], []) + "</div></div>";
  }

  /* =====================================================================================================================
     REPEAT — Repeat dialog, property states, stop confirmation, copy header (06 §3 recurring tasks; schedule hosted by 20 Automation Engine)
     @route  no own route: a Dialog opened from the "Repeat" property of /tasks/:taskKey (detail page and side sheet)
     @perm   VIEW tasks.tasks.read · set / change / stop tasks.tasks.update AND tasks.tasks.create (403 "Repeating a task creates new tasks: it needs tasks.tasks.create") · disabled on archived tasks
     @api    GET /tasks/:id/recurrence · PUT /tasks/:id/recurrence {frequency: DAILY|WEEKLY|MONTHLY, interval 1–365, weekdays? [0=Sun…6=Sat] (WEEKLY), month_day? 1–31 (MONTHLY), starts_on YYYY-MM-DD,
             ends_on? YYYY-MM-DD|null, count? 1–1000|null, time "HH:MM" (default 08:00), timezone? IANA (default Organization.default_timezone)} · DELETE /tasks/:id/recurrence (stop; copies stay)
             Called on a COPY, all three act on the original (the series owner).
     @mcp    tasks_recurrence_get · tasks_recurrence_set {id, rule} · tasks_recurrence_stop
     @data   ScheduledJob (20 §7: module TASKS, key tasks.recurrence.<task id>, handler tasks.recurrence.create_instance, kind CRON, cron_expression, timezone, status ACTIVE|COMPLETED|DISABLED, payload {task_id, rule,
             generated, membership_id, service_account_id}, last_run_at, last_run_status, last_error) · Task.recurring_template_task_id (copy → original) · Organization.default_timezone
     @ui     shadcn Dialog (sm:max-w-md): label/field grid — Repeats (Select), Every (Input + "week(s)"), On (weekday toggle chips Mo…Su, WEEKLY) | On day (Select 1–31, MONTHLY; >28 hint "Last day in shorter months"),
             Starts (date Input), Ends (Select: Never | On a date | After a number of copies → date Input / count Input "copies (n made)"), Create at (time Input), Timezone (TimezoneSelect, "Organization default");
             "Next copies: …" + "Last checked …" lines when a rule exists. Footer: "Stop repeating" (ghost, danger tone, only with a rule) · Cancel · "Repeat" (new) / "Save" (existing). Stop opens a ConfirmationDialog.
     @states inline validation: Every "1 to 365" · "Pick at least one day" · "Pick a start date" · "Pick an end date after the start" · copies "1 to 1000" · saving · server errors task_recurrence_invalid,
             task_recurrence_no_future ("This rule has no future day"), task_recurrence_count_reached ("n copies were already created: set a higher count"), task_archived, task_recurrence_not_found (stop)
     @audit  task.recurrence_set {before, after rule} · task.recurrence_stopped {before} · each copy: task.created by the rule's author (channel automation). Events: tasks.task.recurrence_set,
             tasks.task.recurrence_stopped, tasks.task.recurrence_created (workflow trigger "Repeating task created a copy": title, due_date, recurring_template_task_id)
     @note   On each due day at `time` (rule timezone) the job creates ONE copy due that day (idempotent per day; skipped when the original is due that day or archived): title, description, type, priority, team,
             project, workstream, milestone, assignees (only others when the author has tasks.tasks.assign), labels, checklist, estimate, customer_visible; start_date keeps the original's start→due span.
             Copies are never repeated themselves. A new rule defaults to start the day after the task's due date (or tomorrow), WEEKLY on that weekday. End by date or count → job COMPLETED ("Ended").
             Deleting the original deletes its job; copies stay. The job is visible in Automation › Jobs (20).
     ===================================================================================================================== */
  function repeat() {
    const f = (l, h) => '<div style="display:grid;grid-template-columns:96px 1fr;align-items:center;gap:12px;margin-bottom:10px"><span class="muted">' + l + "</span><div>" + h + "</div></div>";
    const box = (t, w) => '<div class="input-fake" style="flex:none;width:' + (w || "100%") + ';color:var(--ink)">' + t + "</div>";
    const days = [["Mo", 1], ["Tu", 0], ["We", 0], ["Th", 0], ["Fr", 0], ["Sa", 0], ["Su", 0]];
    const dlg = '<div class="cd" style="box-shadow:var(--shadow-pop);max-width:460px"><div class="cd-h"><b>Repeat WEB-158</b></div><div class="cd-b">' +
      '<p class="sub-note" style="margin:0 0 14px">A copy of this task is created on each day of the rule, due that day. Copies keep the title, description, type, priority, assignees, labels, checklist and estimate.</p>' +
      f("Repeats", sel("Weekly")) +
      f("Every", '<div style="display:flex;align-items:center;gap:8px">' + box("1", "80px") + '<span class="muted">week</span></div>') +
      f("On", '<div style="display:flex;gap:4px;flex-wrap:wrap">' + days.map((d) => '<span class="seg' + (d[1] ? " on" : "") + '" style="width:34px;text-align:center;padding:5px 0">' + d[0] + "</span>").join("") + "</div>") +
      f("Starts", box("2026-10-27") ) +
      f("Ends", sel("After a number of copies")) +
      f("", '<div style="display:flex;align-items:center;gap:8px">' + box("10", "80px") + '<span class="muted">copies (2 made)</span></div>') +
      f("Create at", box("08:00", "120px")) +
      f("Timezone", sel("Europe/Athens", "globe")) +
      '<div class="sub-note">Next copies: Mon 16 Nov, Mon 23 Nov, Mon 30 Nov, Mon 7 Dec, Mon 14 Dec</div><div class="sub-note">Last checked 9 Nov 2026, 08:00</div>' +
      '</div><div style="display:flex;align-items:center;gap:8px;padding:12px 16px;border-top:1px solid var(--hairline);background:var(--elevated)"><button class="btn ghost" style="color:var(--red)">Stop repeating</button><span style="flex:1"></span>' + btn("Cancel", "", "ghost") + btn("Save", "", "primary") + "</div></div>";
    const variants = '<div class="sub-note" style="margin-top:10px"><b>Monthly</b> replaces “On” with <i>On day</i> ' + tok("Select 1–31") + ' (29–31 → “Last day in shorter months”). <b>Daily</b> shows no day field. Ends <i>Never</i> hides the extra row; <i>On a date</i> shows a date input (min = start). A new rule shows “Repeat” instead of “Save” and no Stop button.</div>';
    /* Property states (TaskRepeatProp) */
    const st = (k, h) => '<div class="kvr"><span>' + k + "</span><b style=\"text-align:left\">" + h + "</b></div>";
    const states = cd("<b>Repeat property · states</b><span class='r muted'>TaskRepeatProp</span>",
      st("No rule (can edit)", rp("copy") + " " + muted("Set repeat")) +
      st("No rule (read-only)", rp("copy") + " " + muted("Does not repeat")) +
      st("Active (original)", '<span style="display:inline-flex;align-items:center;gap:6px">' + rp("rule") + " Every week on Monday, 10 times</span><br><small class=\"muted\">Next copy Mon 16 Nov at 08:00</small>") +
      st("Ended", rp("rule") + " Every week on Monday, 10 times<br><small class=\"muted\">Ended</small>") +
      st("Last run failed", rp("rule") + " Every day<br><small style=\"color:var(--red)\">Last run failed: …last_error</small>") +
      st("Copy (WEB-171)", '<small class="muted">Copy of <a href="#tasks/detail">WEB-158</a></small><br>' + rp("rule") + " Every week on Monday, 10 times") +
      st("Copy, rule stopped", '<small class="muted">Copy of WEB-158</small><br>' + rp("copy") + " " + muted("No longer repeats")));
    /* Header of a copy on the task detail: "WEB-171 · ⟳ Repeat of WEB-158" (TaskDetail.recurring_template: TaskRef) */
    const copyHead = cd("<b>Copy detail header</b><span class='r muted'>Task.recurring_template</span>", '<div class="rowx" style="gap:6px"><span class="muted">WEB-171</span><span class="muted">·</span>' + rp("copy", 12) + '<span class="muted">Repeat of</span><a href="#tasks/detail">WEB-158</a><span style="flex:1"></span>' + more + '</div><h3 style="margin:6px 0 0;color:var(--ink)">Weekly dependency update review</h3>');
    /* Stop confirmation (ConfirmationDialog, destructive) → DELETE /tasks/:id/recurrence · task.recurrence_stopped */
    const stop = cd("<b>Stop repeating WEB-158?</b>", '<p class="sub-note" style="margin:0 0 12px">No more copies are created. Copies already created stay.</p><div style="display:flex;justify-content:flex-end;gap:8px">' + btn("Cancel", "", "ghost") + '<button class="btn" style="color:var(--red);border-color:var(--red)">Stop repeating</button></div>');
    return '<div class="a-page">' + head("Repeat a task", "Dialog opened from the Repeat property of WEB-158 · Weekly dependency update review", "") +
      '<div class="g2" style="grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);align-items:start"><div>' + dlg + variants + '<div style="height:12px"></div>' + stop + "</div><div>" + states + '<div style="height:12px"></div>' + copyHead +
      '<div style="height:12px"></div>' + callout("zap", "The schedule is an Automation Engine job (20): <b>Repeat WEB-158</b>, key <code>tasks.recurrence.&lt;task id&gt;</code>. Runs, retries and errors appear in Automation › Jobs. Workflows can start on <b>Repeating task created a copy</b> (tasks.task.recurrence_created).") + "</div></div>" +
      dm(["ScheduledJob (20) · module TASKS, key tasks.recurrence.<task id>, handler tasks.recurrence.create_instance, cron_expression, timezone, status, payload {task_id, rule, generated, membership_id, service_account_id}, last_run_at, last_run_status, last_error", "Task · recurring_template_task_id (copies → original), due_date, start_date, archived_at", "Organization · default_timezone"], []) + "</div>";
  }

  const MAP = { mine, all, create, board, backlog, timeline, detail, cycles, releases, workload, reports, settings, archived, repeat };
  const CRUMB = { detail: "WEB-142", archived: "Archived", repeat: "WEB-158 · Repeat" };
  window.VIEWS.tasks = { html: function (s) { return (MAP[s || "mine"] || MAP.mine)(s); }, crumb: function (s) { return CRUMB[s] || ""; }, fill: false };
})();
