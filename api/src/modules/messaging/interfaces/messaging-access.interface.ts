import { Channel, ChannelMember } from 'generated/prisma';

export type ChannelWithMe = Channel & { me: ChannelMember | null };
