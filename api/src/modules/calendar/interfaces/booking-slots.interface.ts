import { Interval } from './availability.interface';
import { BookingHostAssignment } from 'generated/prisma';

export interface BookingSlot extends Interval {
    host_ids: string[];
}

export interface SlotLink {
    id: string;
    organization_id: string;
    duration_minutes: number;
    slot_interval_minutes: number;
    buffer_before_minutes: number;
    buffer_after_minutes: number;
    min_notice_minutes: number;
    max_days_ahead: number;
    available_from: Date | null;
    available_until: Date | null;
    max_bookings_per_day: number | null;
    host_assignment: BookingHostAssignment;
    availability_schedule_id: string | null;
    timezone: string | null;
    hosts: { membership_id: string; priority: number; availability_schedule_id: string | null }[];
}
