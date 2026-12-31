---
title: Manage member sessions
summary: See where members are signed in and sign out a device right away, for example after a lost laptop.
order: 88
keywords: [sessions, signed in devices, force logout, sign out user, lost laptop, stolen device, revoke session]
permissions: [users.sessions.read, users.sessions.revoke]
mcp_tools: [users_sessions_list, users_sessions_revoke, users_sessions_revoke_all]
related: [sign-out-other-sessions, offboard-or-remove-a-member, set-sign-in-and-security-rules]
---

[Sessions](/admin/sessions) lists the devices where members of your organization are signed in, with browser, IP address, approximate location and last activity.

## Before you start
You need permission to view sessions, and permission to revoke sessions to sign one out.

## Steps
1. Go to [Sessions](/admin/sessions).
2. Search by IP address, browser or name, or filter by member.
3. Open the row's actions and click **Revoke this session**.
4. Optionally enter a **Reason**, for example `Lost laptop`. It is kept in the audit log.
5. Click **Revoke**.

The device is signed out of your organization immediately and must sign in again to work in it. Sessions belong to the person's account, so the same device stays signed in to any other organizations they belong to.

## Good to know
- Members can end their own sessions in [Settings → Sessions](/settings/sessions), unless your security rules turn that off. When any organization a person belongs to turns it off, that person cannot view or end their own sessions.
- To stop someone signing in again, suspend or offboard them. See [Manage a member](/guide/admin/manage-a-member).
- Session length and idle timeout are set in [Sign-in & security](/admin/security).
