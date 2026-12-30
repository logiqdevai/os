---
title: Repeat a task
summary: Make a task come back every day, every week on chosen days, every month or every few days, weeks or months, with an optional end.
order: 25
keywords: [recurring task, repeat, repeating, recurrence, every week, every month, daily task, weekly task, routine, schedule, stop repeating]
permissions: [tasks.tasks.update, tasks.tasks.create]
mcp_tools: [tasks_recurrence_get, tasks_recurrence_set, tasks_recurrence_stop]
related: [create-a-task, update-and-assign-a-task, archive-or-delete-a-task]
---

A repeating task creates a new copy of itself on each day of its rule, due that day. Use it for routine work such as a weekly report, a monthly invoice check or a daily stand-up note.

## Before you start
- You need permission to edit tasks and permission to create tasks (each copy is a new task).
- Copies are created under your name and your permissions. If you later lose access to the team or project, the copies stop and the last run shows the error.

## Set a repeat rule
1. Open the task from [All tasks](/tasks/all) or [My tasks](/tasks).
2. In the properties panel, click **Set repeat** next to **Repeat**.
3. Choose how often in **Repeats**:
   - **Daily** — every day, or every few days with **Every**.
   - **Weekly** — pick the days of the week, and **Every** 2 for every other week.
   - **Monthly** — pick the day of the month. Days 29, 30 and 31 fall on the last day of shorter months.
4. Set **Starts** — the first day a copy can be created. It starts the day after the task is due (or tomorrow), because the task itself is the first one.
5. Set **Ends** — **Never**, **On a date**, or **After a number of copies**.
6. Set **Create at** (the time of day the copy is made) and the **Timezone**.
7. Click **Repeat**.

The **Repeat** property now shows the rule, for example "Every 2 weeks on Monday", and the day of the next copy. The task gets a repeat icon in task lists and on board cards.

## What a copy contains
- The title, description, type, priority, team, project, assignees, labels, checklist, estimate and client portal visibility of the original.
- The due date is the day of the copy. If the original has a start date, the copy keeps the same number of days between start and due date.
- The copy starts in the team's default status. It shows **Repeat of** with a link to the original at the top, and a repeat icon in task lists and on board cards.

## Change or stop the repetition
1. Open the original task, or any copy (the copy links to its original).
2. Click the rule next to **Repeat**. Change the rule and click **Save**, or click **Stop repeating** and confirm.

Copies that were already created stay when you stop repeating.

## Good to know
- No copy is made on the day the original itself is due, so you don't get the same task twice.
- While the original task is archived or in the trash, no copies are made. Restoring it starts them again. When the original is deleted permanently, the repetition stops; existing copies stay.
- Editing the original changes what future copies contain. Copies already created don't change.
- The schedule runs in the automation engine. Admins can see each run under the automation jobs.
