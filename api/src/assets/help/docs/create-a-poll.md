---
title: Create a poll and vote
summary: Ask the team one quick question with 2 to 20 options, let people vote, and watch the results update live.
order: 95
keywords: [poll, polls, vote, voting, survey, quick question, choice, anonymous poll, results, decide, poll in chat, share poll, message poll]
permissions: [docs.polls.read, docs.polls.create, docs.polls.vote, docs.polls.update, docs.polls.delete, docs.polls.export]
mcp_tools: [docs_polls_list, docs_polls_get, docs_polls_create, docs_polls_vote, docs_polls_close, docs_polls_update, docs_polls_reopen, docs_polls_archive, docs_polls_unarchive, docs_polls_delete, docs_polls_results_export]
related: [build-a-form, share-a-form-and-review-responses, send-messages-in-a-channel]
---

A poll is one question with 2 to 20 options. People pick an option and the results update for everyone as votes come in.
Use a poll for quick decisions such as a meeting time, a lunch spot or a feature to build first. For several questions, use a [form](/docs/forms).

## Before you start
- To see polls you need `docs.polls.read`. To vote you need `docs.polls.vote`. To create one you need `docs.polls.create`.
  Most roles have all three.
- You can edit, close, reopen, archive and delete your own polls. To do that for other people's polls you need `docs.polls.update`
  (edit, close, archive) or `docs.polls.delete` (delete).

## Create a poll
1. Go to [Polls](/docs/polls) and click **New poll**.
2. Type the **Question** and, if you like, a **Description**.
3. Fill in the **Options**. Click **Add option** (or press Enter in the last option) for more. You need at least two, with different labels.
4. Choose the settings:
   - **Allow more than one choice**: voters can pick several options. Set **Most choices per voter** to limit how many.
   - **Anonymous**: nobody sees who voted for what, not even you.
   - **Voters can change their vote**: on by default. Turn it off to make each vote final.
   - **Show results**: **Always**, **After voting** or **When it closes**. You always see the results of your own poll.
   - **Closes at**: the poll stops taking votes at this time.
5. Click **Create poll**. The poll opens.

You can also create a poll from a conversation in Messages: click **+** in the composer, choose **Poll** and click **Create and share**.
To share an existing poll, click **+**, point to **Share a record** and choose **Docs → Poll**. People vote right in the message.
See [Send messages](/guide/messages/send-messages-in-a-channel).

## Vote
- **Pick one** polls: click an option to vote. Click it again to take your vote back (if vote changes are allowed).
- **Pick any** or **Pick up to** polls: tick the options, then click **Vote**. Change the ticks and click **Update vote** to change it.
- Each option shows its number of votes and a bar once you can see the results. Named polls also show who voted.
- The footer says how many people voted and whether you have voted.

## Manage a poll
Open the poll from [Polls](/docs/polls):
- **Close poll** stops voting. **Reopen** starts it again (and clears a closing time that has passed).
- In the **⋯** menu: **Edit**, **Export results (CSV)** (needs `docs.polls.export`), **Archive** / **Unarchive** and **Delete**.
- Filter the [Polls](/docs/polls) list by **Open** or **Closed**, or search by question.

## Good to know
- After the first vote, **Allow more than one choice** and **Anonymous** can no longer change. You can still rename options and add new ones,
  but options that have votes cannot be removed.
- Anonymous polls never show or export voter names. The export only has the counts per option.
- Archiving a poll also closes it and hides it from the list. To find it again, pick **Archived** in the filter on
  [Polls](/docs/polls), open it and choose **Unarchive** in the **⋯** menu.
- **Delete** moves the poll and its votes to the Docs trash. Restore it from the **Polls** tab of [Trash](/docs/trash)
  (your own polls, or every poll with `docs.polls.delete`) until the trash period ends: [Restore deleted items from the trash](/guide/getting-started/restore-from-the-trash).
- AI assistants can list polls, read results, create polls, vote and close polls with the MCP tools above, using the same permissions.
