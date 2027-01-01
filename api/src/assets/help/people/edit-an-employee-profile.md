---
title: Edit an employee profile
summary: Update an employee's details as HR, or update your own profile and send changes to HR for approval.
order: 20
keywords: [edit employee, update profile, my profile, personal details, emergency contact, change request, self service]
permissions: [employees.employees.update, employees.profile.update_own, employees.personal_data.manage, employees.personal_data.read]
mcp_tools: [employees_employees_update, employees_employees_get, employees_change_requests_list, employees_change_requests_decide, employees_me_get, employees_me_update, employees_me_change_requests_cancel, employees_employees_change_position, employees_employees_availability_set, employees_emergency_contacts_list, employees_emergency_contacts_create, employees_emergency_contacts_update, employees_emergency_contacts_delete, employees_languages_set, employees_languages_delete, employees_equipment_list, employees_equipment_create, employees_equipment_update, employees_hr_documents_list, employees_hr_documents_create, employees_hr_documents_update, employees_hr_documents_delete, employees_hr_notes_list, employees_hr_notes_create, employees_hr_notes_update, employees_hr_notes_delete, employees_me_hr_notes_acknowledge, employees_work_schedules_list, employees_work_schedules_set, employees_employees_archive, employees_employees_restore]
related: [add-an-employee, find-people-and-the-org-chart]
---

## Edit your own profile
1. Go to [My profile](/people/me) and click **Edit**.
2. Change your work contact, personal details, **Bio** and whether you are **Visible in directory**.
3. Add a **Note to HR** if needed and click **Save**.

Some changes may need HR approval. You then see "Sent to HR for approval", and the change applies once HR approves it.
Add emergency contacts from the **Overview** tab. The bin button next to a contact moves it to the People trash.

## Edit someone else's profile (HR)
1. Go to [Employees](/people) and open the person.
2. Click **Edit**, change the fields and click **Save**.

You need permission to edit employees. Personal fields such as personal e-mail or date of birth also need permission to
manage personal data; without it they are hidden. Restricted fields show as **Restricted**.

## Approve profile change requests
1. Go to [Change requests](/people/changes).
2. Click **Review** on a request to see the changes.
3. Add a **Decision note** (shown to the employee) and click **Approve** or **Reject**. Approving applies every change at once.

Whether self-service edits need approval is set in [Settings](/people/settings) on the **Self-service & directory** tab.

## The profile tabs
**Overview**, **Job**, **Leave**, **Attendance**, **Skills**, **Performance**, **Compensation**, **Documents**,
**Equipment**, **HR notes** and **Onboarding**. Tabs you are not allowed to open are hidden.

## Birthday and anniversary notices
When **Birthday notifications** and **Work anniversary notifications** are on in [Settings](/people/settings)
(**General** tab), a notice goes out every morning:

- On someone's birthday (from **Date of birth**), the employee and their manager are notified. The age is never shown.
- On a work anniversary (whole years since **Hire date**), the employee, their manager and the colleagues of their
  department are notified.

People hidden from the directory only get their own notice.

## Deleted items go to the trash
Emergency contacts, languages, HR documents, HR notes, goals and certifications you delete move to the
[People trash](/people/trash). Whoever could delete an item can restore it there until the trash period ends. An item
cannot come back while its employee is in the trash: restore the employee first. [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
