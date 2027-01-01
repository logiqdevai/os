---
title: Build and publish a form
summary: Create a survey, check-in, request or incident report form with the form builder, then publish it.
order: 80
keywords: [form, survey, archive form, unarchive form, questionnaire, feedback form, check-in, incident report, form builder, questions, multi-step form, steps, wizard, page break, separator, divider]
permissions: [docs.forms.create, docs.forms.update, docs.forms.archive, docs.forms.delete]
mcp_tools: [docs_forms_list, docs_forms_get, docs_forms_create, docs_forms_update, docs_forms_publish, docs_forms_close, docs_forms_reopen, docs_forms_archive, docs_forms_unarchive, docs_forms_delete]
related: [share-a-form-and-review-responses, run-an-onboarding-checklist]
---

Forms collect structured answers from your team or the public: feedback surveys, check-ins, equipment requests,
incident reports, exit interviews and more. You build the form, publish it, then assign it or share its link.

## Before you start
- You need permission to create forms (`docs.forms.create`). Changing an existing form needs `docs.forms.update`.

## Build the form
1. Go to [Forms](/docs/forms) and click **New form**.
2. Type the form name and a description at the top.
3. Add questions from the list on the left (click, or drag onto the form): **Short text**, **Long text**, **Number**, **Email**, **Single choice**, **Multiple choice**, **Checkbox**, **Scale**, **Date**, **File upload** and **Signature**.
4. Click a question to edit it in the **Field** tab on the right: **Question**, **Help text**, **Type**, **Required** and **Visible to respondents**. Choice questions have **Options**; a **Scale** has a minimum, maximum and labels.
5. Use **Add section** to group questions under a heading. Move, duplicate or remove questions with the buttons on each question.
   - **Add step** splits the form into steps. Everything after a step goes on the next page, and respondents use **Back** and **Next**.
     Give each step a title (for example "Your details" or "Equipment"). Move or remove a step with its buttons; removing it keeps its questions.
   - **Separator** (under **Layout** on the left) draws a line between questions. Move or remove it like a question.
6. In the **Form** tab, set:
   - **Kind** (for example **Feedback survey** or **Incident report**).
   - **Confirmation message** shown after submitting.
   - **Anonymous / public link**: answers are not linked to a person, and the published form gets a public link.
   - **Allow several responses per person**.
   - **Responses need review**.
7. Click **Create form**. From then on, changes save automatically.
8. Check the **Preview** tab, then click **Publish**.

## Good to know
- Each publish creates a new version of the form (shown as v1, v2 …).
- **Close** stops new responses; **Reopen** accepts them again.
- **Archive** (needs `docs.forms.archive`) stops responses, makes the form read-only and hides it from the list. To bring it
  back, pick **Archived** in the status filter on [Forms](/docs/forms), open the form and click **Unarchive**. It comes back
  closed (or as a draft if it was never published); click **Reopen** to accept responses again.
- Removing a question from a form with responses keeps the old answers in the saved responses.
- In a form with steps, respondents see **Step 2 of 3** and a progress bar. **Next** checks the current step's required
  questions before moving on. **Submit** is on the last step. The public link works the same way.
- Steps, sections and separators are layout only: they hold no answers and don't appear in responses, the summary or the export.
- The bin button moves the form, with its versions and responses, to the Docs trash (`docs.forms.delete`). It stops accepting
  responses at once. Restore it from the **Forms** tab of [Trash](/docs/trash) until the trash period ends: [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
- Next: [Share a form and review responses](/guide/docs/share-a-form-and-review-responses).
