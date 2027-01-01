---
title: Manage leave types, policies, holidays and balances
summary: Set up the kinds of leave, how many days people get, company holidays, and correct individual balances.
order: 50
keywords: [leave policy, leave types, entitlement, accrual, carry over, public holidays, adjust balance, allowance, archive policy, restore policy]
permissions: [employees.leave.manage_policies, employees.leave.manage_balances, employees.settings.manage]
mcp_tools: [employees_leave_balances_read, employees_leave_types_list, employees_leave_types_create, employees_leave_types_update, employees_leave_types_archive, employees_leave_types_restore, employees_leave_policies_list, employees_leave_policies_create, employees_leave_policies_update, employees_leave_policies_archive, employees_leave_policies_restore, employees_leave_policies_assign, employees_leave_policy_assignments_list, employees_holidays_list, employees_holidays_create, employees_holidays_update, employees_holidays_delete, employees_branch_holidays_list, employees_branch_holidays_create, employees_branch_holidays_delete, employees_leave_balance_transactions_list, employees_leave_balances_adjust, employees_leave_calendar_read, employees_settings_get, employees_settings_update]
related: [request-leave, approve-leave-requests]
---

Leave setup is in [Settings](/people/settings). You need permission to manage leave policies.

## Leave types
On the **Leave types** tab, click **New leave type** (for example Annual leave, Sick leave), fill in the details and click
**Save**. Use **Edit**, **Archive** and **Restore** to change them, and **Show archived** to see archived types.

## Leave policies
On the **Leave policies** tab, click **New policy**, set the entitlement and rules and click **Save**. Click
**Assign to employee** on a policy to apply it to a person. Archiving a policy keeps existing balances; it no longer
applies to new periods. Turn on **Show archived** to see archived policies and choose **Restore** in a policy's row menu
to use it again. A restored policy is not the default; edit it to make it the default again.

## Holidays
On the **Holidays** tab, click **Add holiday** to add a company holiday. Holidays are skipped when leave days are counted.
Leave already approved is not recounted.

## Adjust a balance
1. Go to [Balances](/people/leave/balances). Available days = entitled + accrued + carried + adjusted − used − pending.
2. Click a balance to see its movements.
3. Click **Adjust balance**, enter **Days (±)** and a **Reason** (for example "Carry-over correction"), and click
   **Apply adjustment**.

You need permission to manage leave balances.
