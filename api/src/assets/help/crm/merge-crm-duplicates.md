---
title: Find and merge duplicate records
summary: Review companies, contacts and leads that look the same, merge the real duplicates and dismiss the rest.
order: 100
keywords: [duplicate, dedupe, merge, clean up, double record, same company]
permissions: [crm.companies.merge, crm.contacts.merge, crm.leads.merge]
mcp_tools: [crm_duplicates_read, crm_duplicates_dismiss, crm_records_merge_preview, crm_records_merge, crm_duplicate_rules_list, crm_duplicate_rules_set]
related: [companies-and-contacts, import-crm-records]
---

Duplicates happen after imports or when two people add the same customer. Merging keeps one record and moves
everything linked to the others onto it.

## Before you start
- You need permission to merge the record type (companies, contacts or leads).

## Steps
1. Go to [Duplicates](/crm/duplicates).
2. Choose **Companies**, **Contacts** or **Leads**, and the match key (for example Email, Website domain or VAT number), or **Any match**.
3. For a real duplicate, click **Merge**. For a false match, open the menu and choose **Not a duplicate**.
4. On the merge page, under **1 · Record to keep**, pick the record that stays.
5. For each field that differs, choose which value to keep.
6. Check **3 · What moves to the kept record** (deals, activities, proposals and other links).
7. Click **Merge** and confirm.

## Good to know
- You can also select two records in a list and choose **Merge** from the bulk actions.
- Tags and custom field values are combined. Where both records have a value, the kept record's value stays.
- Merging cannot be undone. The other records are archived and redirect to the kept one.
