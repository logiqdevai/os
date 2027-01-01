---
title: Share a form and review responses
summary: Assign a published form to your team or share its public link, then read, summarize and review the answers.
order: 90
keywords: [form link, public form, assign form, responses, answers, survey results, review response, fill in]
permissions: [docs.forms.assign, docs.forms.read, docs.forms.review, docs.forms.anonymous_responses.read]
mcp_tools: [docs_forms_list, docs_forms_responses_list, docs_forms_summary, docs_forms_assignments_list, docs_forms_recipients_list, docs_forms_assignments_create, docs_forms_assignments_cancel, docs_forms_assigned_list, docs_forms_fill_get, docs_forms_submit, docs_forms_responses_review, docs_forms_responses_export]
related: [build-a-form]
---

Once a form is published you can send it to people in your organization, or share a public link that anyone can fill
in without signing in. Responses and a per-question summary appear on the form.

## Before you start
- The form must be published. See [Build and publish a form](/guide/docs/build-a-form).
- Assigning needs permission to assign forms (`docs.forms.assign`). Reviewing responses needs `docs.forms.review`.

## Assign the form to your team
1. Go to [Forms](/docs/forms) and open the form.
2. Open the **Share** tab.
3. Under **Assign**, choose **Everyone in the organization** or **One member** (then pick the member).
4. Optionally set a **Due** date and a **Message**.
5. Click **Assign**. You see how many people it was assigned to.

Assigned people get a notification and see the form under **Waiting for you** on [Forms](/docs/forms), with a **Fill in** button.

## Share a public link
1. In the form's **Form** settings, turn on **Anonymous / public link**, then **Publish**.
2. In the **Share** tab, under **Public link**, click **Copy**.
3. Send the link (it looks like `/f/…`) or put it on your website. People fill it in without an account and see your confirmation message.

## Review responses
1. Open the form's **Responses** tab.
2. The top shows a summary per question: answer counts for choices and an average for numbers and scales.
3. The table lists each response with **Respondent**, **Submitted**, **Answers** and **Status**.
4. To review a response, use the **Review** menu on its row: **Under review**, **Reviewed** or **Rejected**.

## Good to know
- Responses to anonymous forms show **Anonymous** and need extra permission to view (`docs.forms.anonymous_responses.read`). Viewing them is logged.
- A closed form's public link shows "This form is not available".
