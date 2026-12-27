# Tasks mockup

- App id: `tasks` · open `app-shell.html#tasks` (any route below: `app-shell.html#tasks/<route>`, add `?theme=dark`)
- Feature spec: [`docs/features/06-task-management.md`](../../../../docs/features/06-task-management.md) (read its "Data model (Prisma)" and "Access channels & permissions" first)
- Owned Prisma models (16): `TaskStatus`, `TaskType`, `TaskLabel`, `Cycle`, `Task`, `TaskAssignee`, `TaskLabelAssignment`, `TaskDependency`, `TaskChecklistItem`, `TaskComment`, `TaskAttachment`, `TaskLink`, `TaskStatusHistory`, `TaskWatcher`, `Release`, `ReleaseDeployment`
- Files: `views.js`. `views.js` registers `window.VIEWS.tasks`; the nav panel of the app is the `tasks` entry in `../../core/apps.js`.
- Screens (14): `mine`, `all`, `create`, `board`, `backlog`, `timeline`, `detail`, `cycles`, `releases`, `workload`, `reports`, `settings`, `archived`, `repeat`
  - `archived` = the archived-only view of `/tasks/all?archived=1` with Restore (row menu, bulk bar, detail notice) — `tasks.tasks.archive`, `tasks_tasks_restore`, `task.restored`
  - `repeat` = the Repeat dialog of a task (daily / weekly / monthly rule, end by date or count), the Repeat property states and a copy's header — `GET/PUT/DELETE /tasks/:id/recurrence`, `tasks_recurrence_*`, `task.recurrence_set` / `task.recurrence_stopped`
  - Task type: Type picker on `create` and `detail`, Type filter + column on `all`, type icon on rows and cards; types are managed on `settings` → Types

Every screen function carries `@screen @route @perm @api @mcp @data @ui @states @audit @note @gap` comments (legend: `../../README.md`) and ends with a Data model footer (review-only, do not ship).
