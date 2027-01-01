---
title: Convert a lead into a company, contact and deal
summary: Turn a qualified lead into a CRM company, contact and deal in one step, with an optional billing profile for invoicing.
order: 20
keywords: [qualify, convert lead, lead conversion, promote lead, turn lead into customer]
permissions: [crm.leads.convert, crm.companies.create, crm.contacts.create, crm.deals.create, finance.billing_profiles.manage]
mcp_tools: [crm_leads_convert, crm_leads_get, crm_leads_convert_preview]
related: [add-a-lead, invoice-a-lead, lead-to-proposal, manage-deals]
---

When a lead is qualified, convert it. Conversion links or creates the company and the contact, can create a deal in
your pipeline, and moves the lead's activities and notes to the new records. The lead is then marked converted.

## Before you start
- You need permission to convert leads.
- To create new records during conversion you also need permission to create companies, contacts and deals.
- To create the billing profile at the same time you need permission to manage billing profiles.

## Steps
1. Go to [Leads](/crm/leads) and open the lead.
2. Click **Convert**. The **Convert lead** dialog opens.
3. In **Company**, choose **Link existing**, **Create new** or **Skip**.
   - With **Link existing**, pick the company. Matching companies (same name, website or email) are suggested.
   - With **Create new**, check the **Name** and **Website** taken from the lead.
4. In **Contact**, choose **Link existing**, **Create new** or **Skip**. A new contact gets **First name**, **Last name** and **Email** from the lead.
5. In **Deal**, leave the switch on to create a deal. Check **Deal name**, **Pipeline**, **Stage**, **Value** and **Expected close**.
6. In **Billing profile**, switch it on if you want to invoice this customer. It is created from the company's CRM details.
7. Click **Convert lead**.

The app opens the new deal. If you skipped the deal, it opens the company, or the contact if there is no company.

## What conversion creates
| Part | Result |
| -- | -- |
| Company | Linked or created. New companies keep the lead's source and owner. |
| Contact | Linked or created, and attached to the company. |
| Deal | Created in the chosen pipeline and stage, linked to the company and contact. |
| Billing profile | Created for the company if you switched it on. Skipped if the company already has one. |
| History | The lead's activities and notes move to the new records. Custom field values carry over where the field is shared. |

## Good to know
- The lead's **Country** is copied to the new company and contact, and to a linked existing company or contact that has no country yet.
- A lead can be converted only once.
- The billing profile needs a company. It is not available when you skip the company.
- The deal shows **From lead** with a link back to the converted lead.
- To convert and go straight to a proposal, click **Create proposal** on the lead instead. See [From lead to deal to proposal](/guide/crm/lead-to-proposal).
- Next step ideas: [send a proposal](/guide/crm/lead-to-proposal) or [invoice the customer](/guide/crm/invoice-a-lead).
