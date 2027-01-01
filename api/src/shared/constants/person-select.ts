import type { Prisma } from 'generated/prisma';

/**
 * The one Prisma select for a person shown in a response (owner, assignee, author, actor, attendee, participant…).
 * `profile_photo_key` is swapped for `profile_photo_url` on the way out (shared/media/media-urls.ts), so every list,
 * picker, chip, comment and activity row can show the photo (initials as fallback) with the app's `<MemberAvatar>`.
 * Use these instead of writing `{ display_name, first_name, last_name, email }` inline.
 */
export const USER_SUMMARY_SELECT = {
    id: true,
    email: true,
    display_name: true,
    first_name: true,
    last_name: true,
    profile_photo_key: true,
} satisfies Prisma.UserSelect;

/** A membership reference: id, job title and the user summary. */
export const MEMBER_SUMMARY_SELECT = {
    id: true,
    job_title: true,
    user: { select: USER_SUMMARY_SELECT },
} satisfies Prisma.MembershipSelect;

/** A membership reference without the job title, as a ready `include` value. */
export const MEMBER_PERSON = { select: { id: true, user: { select: USER_SUMMARY_SELECT } } } satisfies { select: Prisma.MembershipSelect };
