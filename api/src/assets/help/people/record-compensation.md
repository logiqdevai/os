---
title: Record salary and compensation
summary: Add a new pay record for an employee, which also sets their hourly cost for profitability.
order: 100
keywords: [salary, compensation, pay rise, wage, hourly cost, pay, raise]
permissions: [employees.compensation.manage, employees.compensation.read]
mcp_tools: [employees_employees_get, employees_compensation_list, employees_compensation_create]
related: [see-project-profitability, set-billing-rates]
---

Compensation is sensitive. Only people with permission to read compensation see the **Compensation** tab.

## Before you start
- You need permission to manage compensation.

## Steps
1. Go to [Employees](/people) and open the person.
2. Open the **Compensation** tab and click **New record**.
3. Fill in **Effective from**, **Pay type**, **Base amount**, **Currency** and **Weekly hours**.
4. Fill in **Cost per hour**, or leave it empty to have it derived.
5. Add a **Reason** (for example "Annual raise") and click **Save**.

The current record ends the day before the new one starts. **Compensation history** lists every record.

## Good to know
- The hourly cost is used to calculate employee cost. Project costing in Time tracking uses the cost rates in
  [Billing rates](/time/rates).
