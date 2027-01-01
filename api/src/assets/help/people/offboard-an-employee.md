---
title: Offboard an employee
summary: Start offboarding with the last working day, collect equipment, and close the employee record.
order: 110
keywords: [offboarding, leaver, termination, resign, last day, exit, archive employee, return equipment, delete employee, remove employee record, restore employee, trash]
permissions: [employees.employees.offboard, employees.employees.archive, employees.equipment.manage, employees.employees.delete, employees.trash.manage]
mcp_tools: [employees_checklists_start, employees_employees_update, employees_trash_list, employees_trash_restore, employees_employees_offboarding_start, employees_employees_offboarding_complete, employees_employees_archive, employees_employees_restore, employees_employees_delete, employees_equipment_list, employees_equipment_update, employees_checklists_available_list]
related: [add-an-employee, restore-from-the-trash]
---

## Before you start
- You need permission to offboard employees.

## Steps
1. Go to [Employees](/people) and open the person.
2. Click the more actions button (three dots) and choose **Start offboarding**.
3. Fill in **Last working day**, pick the **Reason**, add **Details** and set **Eligible for rehire**, and click **Start offboarding**.
   The status becomes Offboarding.
4. On the **Equipment** tab, click **Mark returned** for each item as it comes back. Open items show up in offboarding
   until returned.
5. When everything is done, choose **Complete offboarding** in the more actions menu. This closes the position and
   compensation and cancels open leave: drafts and pending requests are cancelled and the days they held are released,
   and approved leave after the last working day is cancelled and its days go back to the balance.

## Archive the record
Choose **Archive** in the more actions menu to hide the employee from lists and pickers. You need permission to archive
employees.

To bring an archived employee back, set the employee list filter from **Active** to **Archived**, open the employee and
choose **Restore** in the more actions menu. The same permission is needed.

## Delete the record
Only delete an employee record that should not exist at all (for example one created by mistake). For people who leave,
offboard and archive instead, so their history stays.

1. Open the person, click the more actions button (three dots) and choose **Move to trash**.
2. Confirm with **Move to trash**.

The HR record, with its leave, attendance, reviews, compensation and documents, moves to the People trash. The member's
account in the organization stays. You need permission to delete employee records.

## Restore a deleted record
1. Go to [Trash](/people/trash) in the People sidebar.
2. Find the person (the trash shows only their name, job title and department) and click **Restore**.

- Records stay in the trash for the trash period (30 days by default), then they are deleted permanently with
  everything they hold. People who manage the People trash can delete records forever, empty the trash and change the
  period in [People settings](/people/settings) (**Trash** tab). See
  [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
- While a record is in the trash you cannot add a new employee record for the same member or reuse its employee
  number. Restore it, or delete it permanently first.
