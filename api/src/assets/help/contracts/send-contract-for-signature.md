---
title: Send a contract for signature
summary: Send the approved version to the signatories; each verifies their email and signs online. Track progress and get the certificate.
order: 40
keywords: [e-signature, esign, sign contract, signing link, signature request, docusign, resend signature, certificate]
permissions: [contracts.signatures.send, contracts.signatures.read, contracts.signatures.cancel]
mcp_tools: [contracts_signatures_send, contracts_signatures_list, contracts_signatures_resend, contracts_signatures_get, contracts_signatures_certificate_get, contracts_signatures_remind, contracts_signatures_link_reissue, contracts_signatures_cancel]
related: [review-and-approve-a-contract, contract-parties-and-signers]
---

Sending locks the approved version and records its content hash. Each signer gets a link, verifies their email with
a code, and signs by drawing their signature (with a finger, pen or mouse) or by typing their name.

## Before you start
- The current version must be approved.
- Required signatories must be on the **Parties** tab.
- You need permission to send signature requests.

## Steps
1. Open the contract from [All contracts](/contracts) and click **Send for signature** (or go to the **Signatures** tab).
2. Check the list of signers.
3. Choose the **Signing order**: **In order (one after another)** or **All at once**.
4. Set **Expires after (days)** and an optional **Message to signers**.
5. Click **Lock and send**. The **Signing links** window lists each signer with their link, a copy button and whether
   the link was **Emailed**, still **Waits for earlier signers**, or needs you to **Share the link** (email not set up).

## Track and follow up
- [Signature requests](/contracts/signatures) lists every contract out for signature and each signer's progress.
- On the contract's **Signatures** tab, use **Resend** to send new links (earlier links stop working), **New link** for one signer, or **Cancel** to stop the request and unlock the version.
- When everyone has signed, open **Certificate** for the completion certificate. Download the **Signed PDF** from the **Document** tab.

## Good to know
- The signing page, the invitation, reminders and the completed and declined emails use the contract's **Language**
  (set it with **Edit** on the contract). A contract created from a proposal starts in the proposal's language.
- Placeholders such as `{{contract.start_date}}` are filled in on the signing page and in the PDF.
- Signers can decline with a reason. A declined request can no longer be signed.
- Clients with portal access can also sign under **Agreements** in the client portal, if their portal role allows it.
