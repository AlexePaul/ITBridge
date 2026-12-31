import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Like, Not, Repository } from 'typeorm';
import { ClassSession } from 'src/entities/class-session.entity';
import { Lead } from 'src/entities/lead.entity';
import { OutboxMessage } from 'src/entities/outbox-message.entity';
import type { Profile } from 'src/entities/profile.entity';
import { ClassSessionStatus } from 'src/enum/class-session-status.enum';
import { OutboxStatus } from 'src/enum/outbox-status.enum';
import { familyContact } from 'src/modules/mail/family-contact';
import { missingMailConfiguration } from 'src/modules/mail/mail.service';
import { mailAudience } from 'src/modules/mail/mail-audience';
import { CANCELLED_DEDUPE_PREFIX, MOVED_DEDUPE_PREFIX, REINSTATED_DEDUPE_PREFIX } from './class-session-notifier';

/** One family told about a class, with what to write to it on WhatsApp. */
export interface ClassAnnouncementFamily {
    parentId: number;
    name: string;
    phone: string | null;
    /** Whether the same words also left, or are leaving, by email. */
    emailed: boolean;
    text: string;
}

/** The last thing the school said about a class. `key` tells one announcement from the next. */
export interface ClassAnnouncement {
    key: string | null;
    families: ClassAnnouncementFamily[];
}

/**
 * Who has just been told that a class changed, and in what words.
 *
 * Read back from the messages the change wrote, not worked out again from the group: they are the
 * one place that still knows a visiting family after a cancellation released its child, and each
 * already carries the sentence meant for that family. A family without an email has a message too,
 * marked undeliverable, and is the one that hears nothing unless somebody writes to it.
 */
@Injectable()
export class ClassAnnouncementService {
    constructor(
        @InjectRepository(OutboxMessage) private readonly messages: Repository<OutboxMessage>,
        @InjectRepository(ClassSession) private readonly sessions: Repository<ClassSession>,
        @InjectRepository(Lead) private readonly leads: Repository<Lead>,
    ) {}

    async latestFor(sessionId: number): Promise<ClassAnnouncement> {
        const session = await this.sessions.findOne({ where: { id: sessionId } });
        if (!session) throw new NotFoundException('Class session not found');
        // Only what is still true of the class: a holiday calls classes off without a word, and the
        // note about an earlier move would then invite families to a class that is not held.
        const prefixes = session.status === ClassSessionStatus.CANCELLED ? [CANCELLED_DEDUPE_PREFIX] : [MOVED_DEDUPE_PREFIX, REINSTATED_DEDUPE_PREFIX];
        const newest = await this.messages.findOne({
            where: prefixes.map((prefix) => ({ dedupeKey: Like(`${prefix}${sessionId}:%`) })),
            order: { id: 'DESC' },
        });
        if (!newest?.dedupeKey) return { key: null, families: [] };

        // `<what>:<session>:<which announcement>:<parent>`, so everything but the parent is one announcement.
        const key = newest.dedupeKey.slice(0, newest.dedupeKey.lastIndexOf(':'));
        const rows = await this.messages.find({ where: { dedupeKey: Like(`${key}:%`) }, relations: { profile: true } });
        const told = rows.flatMap((row) => (row.profile ? [{ row, family: row.profile }] : []));
        const booked = await this.bookingPhones(told.filter(({ family }) => !familyContact(family).phone).map(({ family }) => family.id));

        // Queued counts only while families are written to: with their email off, nobody else has heard.
        const sending = mailAudience() === 'everyone' && missingMailConfiguration().length === 0;

        const families = told.map(({ row, family }) => ({
            parentId: family.id,
            name: `${readerOf(family).firstName} ${readerOf(family).lastName}`.trim(),
            phone: familyContact(family).phone ?? booked.get(family.id) ?? null,
            emailed: row.status === OutboxStatus.SENT || (sending && row.status !== OutboxStatus.UNDELIVERABLE && row.status !== OutboxStatus.FAILED),
            // The greeting follows the email's reader, who may not be the one with the phone.
            text: row.bodyText.replace(`Bună, ${familyContact(family).firstName}!`, `Bună, ${readerOf(family).firstName}!`),
        }));
        families.sort((a, b) => Number(a.emailed) - Number(b.emailed) || a.name.localeCompare(b.name, 'ro'));
        return { key, families };
    }

    /** A trial booked on the site has no number on its family, only on the booking. */
    private async bookingPhones(profileIds: number[]): Promise<Map<number, string>> {
        const phones = new Map<number, string>();
        if (profileIds.length === 0) return phones;
        const leads = await this.leads.find({
            where: { profile: { id: In(profileIds) }, parentPhone: Not(IsNull()) },
            relations: { profile: true },
            order: { createdAt: 'DESC', id: 'DESC' },
        });
        for (const lead of leads) {
            if (lead.profile && lead.parentPhone && !phones.has(lead.profile.id)) phones.set(lead.profile.id, lead.parentPhone);
        }
        return phones;
    }
}

/** The parent whose number the chat opens. */
function readerOf(family: Profile): { firstName: string; lastName: string } {
    if (family.messagesToSecond && family.secondFirstName && family.secondPhone) {
        return { firstName: family.secondFirstName, lastName: family.secondLastName ?? '' };
    }
    return { firstName: family.firstName, lastName: family.lastName };
}
