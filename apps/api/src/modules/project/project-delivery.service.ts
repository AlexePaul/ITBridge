import { familyContact } from 'src/modules/mail/family-contact';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { createHash } from 'crypto';
import { Project } from 'src/entities/project.entity';
import { OutboxAttachment } from 'src/entities/outbox-message.entity';
import { ProjectStatus } from 'src/enum/project-status.enum';
import { OutboxService } from 'src/modules/mail/outbox.service';
import { projectFileKey, projectThumbnailKey } from './project.keys';
import { MAX_ATTACHMENT_BYTES } from 'src/modules/mail/mail.service';
import { composeProjectDelivery, DeliveredProject } from './project-mail';
import { SendProjectsDto } from './dto/sendProjects.dto';

/** Mirrors `SendProjectsResult` from the contract; the shapes are checked against it in `contract.ts`. */
export interface SendReportRecipient {
    parentId: number;
    parentName: string;
    email: string | null;
    projectIds: number[];
    reason?: 'no_email';
}

export interface SendReport {
    queued: SendReportRecipient[];
    skipped: { projectId: number; reason: 'already_sent' | 'upload_incomplete' }[];
    undeliverable: SendReportRecipient[];
}

/**
 * How many thumbnails one message carries.
 *
 * Not a technical ceiling — it is the size of the email a parent opens on a phone. Past three
 * pictures the message is a slideshow rather than a note, and the remaining documents are still
 * listed by name; nothing is hidden, only unpictured.
 */
const MAX_INLINE_THUMBNAILS = 3;

/** Kept free for the thumbnails, which are read first and capped at about 100 KB each. */
const THUMBNAIL_BUDGET_BYTES = 400 * 1024;

/** What travels as an attachment. Code and archives stay out: mail providers refuse some of them, and with them the message. */
const ATTACHABLE = /^(image\/|application\/pdf$|application\/x\.scratch\.)/;

/**
 * The send an admin presses. E14/S4.
 *
 * Separate from `ProjectService` because it is a different job: that one is about what a document
 * *is*, this one about what leaves the building. The mechanism itself belongs to E17/S8 — this is
 * only what "send" means for a child's work.
 */
@Injectable()
export class ProjectDeliveryService {
    private readonly logger = new Logger('Projects');

    constructor(
        @InjectRepository(Project) private readonly projectRepository: Repository<Project>,
        private readonly outbox: OutboxService,
        private readonly dataSource: DataSource,
    ) {}

    /**
     * Queues one message per parent for the documents an admin has ticked. E14/S4.
     *
     * Three rules, all of them load-bearing:
     *
     *  - **The selection is per group, the sending is per parent.** One press produces N messages,
     *    each with exactly one recipient and exactly that recipient's own children's documents.
     *    Nothing a child built reaches another family, as a thumbnail, a title or a link.
     *  - **A parent with two children in the same press gets one message**, listing both. Being
     *    triggered by a human is not a loophole through the anti-burst rule in E17/S6.
     *  - **A second press sends nothing.** A document already `sent` is skipped and the admin is
     *    told why, so a nervous click on a slow connection cannot double a group.
     *
     * The queueing and the status change are one transaction. That is the word *transactional* in
     * "transactional outbox": either the parent is going to be written to and the document says so,
     * or neither happened. Split apart, a crash in between produces a document marked sent that
     * nobody will ever receive — which is worse than one sent twice, because nothing shows it.
     */
    async send(dto: SendProjectsDto, _userId: number): Promise<SendReport> {
        const projects = await this.projectRepository.find({
            where: { id: In(dto.projectIds) },
            relations: ['child', 'child.parent', 'child.group', 'versions', 'versions.files', 'links'],
        });

        const missing = dto.projectIds.filter((id) => !projects.some((project) => project.id === id));
        if (missing.length > 0) {
            throw new NotFoundException(`No such project: ${missing.join(', ')}`);
        }

        const report: SendReport = { queued: [], skipped: [], undeliverable: [] };
        const sendable: Project[] = [];

        for (const project of projects) {
            if (project.status === ProjectStatus.SENT) {
                report.skipped.push({ projectId: project.id, reason: 'already_sent' });
                continue;
            }
            // A file whose bytes never finished arriving would mail a parent a link to nothing. The
            // large-upload road registers the row before the object exists, so this is a real state
            // and not a defensive check.
            if (project.versions.some((version) => version.files.some((file) => !file.uploadedAt))) {
                report.skipped.push({ projectId: project.id, reason: 'upload_incomplete' });
                continue;
            }
            sendable.push(project);
        }

        for (const [, group] of groupByParent(sendable)) {
            const parent = group[0].child.parent;
            const recipient: SendReportRecipient = {
                parentId: parent.id,
                parentName: `${parent.firstName} ${parent.lastName}`.trim(),
                email: familyContact(parent).email,
                projectIds: group.map((project) => project.id),
            };

            if (!recipient.email) {
                // Not skipped silently: a parent who does not get their child's documents is not
                // getting their invoices either. The report answers the admin standing in front of
                // the screen; the outbox row answers the question asked three weeks later — E17/S5,
                // which now exists, so this writes to both.
                report.undeliverable.push({ ...recipient, reason: 'no_email' });
                await this.outbox.queueOrRecord(
                    { email: recipient.email },
                    {
                        subject: `Proiectele lui ${group[0].child.firstName}`,
                        bodyText: `Nu am putut trimite ${group.length} document(e) către ${recipient.parentName}.`,
                        profileId: parent.id,
                    },
                );
                continue;
            }

            await this.queueFor(recipient.email, group);
            report.queued.push(recipient);
        }

        return report;
    }

    /**
     * One parent, one message, and the documents marked sent in the same transaction.
     */
    private async queueFor(email: string, projects: Project[]): Promise<void> {
        const items: DeliveredProject[] = projects.map((project) => ({
            childFirstName: project.child.firstName,
            title: project.title,
            ...(project.hasThumbnail ? { contentId: contentIdFor(project.id) } : {}),
            links: (project.links ?? []).map((link) => link.url),
        }));

        const attachments: OutboxAttachment[] = projects
            .filter((project) => project.hasThumbnail)
            .slice(0, MAX_INLINE_THUMBNAILS)
            .map((project) => ({
                filename: `proiect-${project.id}.jpg`,
                contentId: contentIdFor(project.id),
                storageKey: projectThumbnailKey(project.id),
            }));

        // Anything past the picture budget keeps its place in the list but loses its `cid:`
        // reference, because a `cid:` with no attachment behind it renders as a broken image — worse
        // than a line of text.
        const attachedIds = new Set(attachments.map((attachment) => attachment.contentId));
        for (const item of items) {
            if (item.contentId && !attachedIds.has(item.contentId)) delete item.contentId;
        }

        // The work itself, so nobody has to ask for it: every file that fits, the rest by request.
        let room = MAX_ATTACHMENT_BYTES - THUMBNAIL_BUDGET_BYTES;
        for (const [index, project] of projects.entries()) {
            const latest = [...project.versions].sort((a, b) => b.versionNumber - a.versionNumber)[0];
            for (const file of latest?.files ?? []) {
                if (!ATTACHABLE.test(file.contentType) || file.sizeBytes > room) {
                    items[index].fileLeftOut = true;
                    continue;
                }
                room -= file.sizeBytes;
                attachments.push({ filename: file.originalName, storageKey: projectFileKey(project.id, latest.id, file.id) });
            }
        }

        const parent = projects[0].child.parent;
        const mail = composeProjectDelivery(familyContact(parent).firstName, items);

        await this.dataSource.transaction(async (manager) => {
            const queued = await this.outbox.queue(
                {
                    to: email,
                    subject: mail.subject,
                    bodyText: mail.bodyText,
                    bodyHtml: mail.bodyHtml ?? null,
                    attachments,
                    // Derived from the exact set of documents, so pressing send twice on the same
                    // selection collides in the database rather than in a check that races two
                    // admins on two screens. `status` already stops the ordinary second press; this
                    // stops the simultaneous one.
                    dedupeKey: deliveryDedupeKey(parent.id, projects),
                    profileId: parent.id,
                },
                manager,
            );

            await manager.update(
                Project,
                projects.map((project) => project.id),
                {
                    status: ProjectStatus.SENT,
                    sentAt: new Date(),
                    sentToEmail: email,
                    sentOutboxMessageId: queued?.id ?? null,
                },
            );

            if (!queued) {
                // The identical message is already in the queue. The documents are still marked
                // sent, because they are: one message covering them exists and is going out.
                this.logger.log(`Delivery for parent ${parent.id} was already queued; marked ${projects.length} document(s) as sent without a second message.`);
            }
        });
    }
}

function groupByParent(projects: Project[]): Map<number, Project[]> {
    const byParent = new Map<number, Project[]>();
    for (const project of projects) {
        const key = project.child.parent.id;
        const existing = byParent.get(key);
        if (existing) existing.push(project);
        else byParent.set(key, [project]);
    }
    return byParent;
}

/** `cid:` has to be stable between the HTML and the attachment, and unique within the message. */
function contentIdFor(projectId: number): string {
    return `proiect-${projectId}`;
}

/**
 * Hashed rather than spelled out: `dedupeKey` is 255 characters, and a press covering twenty
 * documents would run past that with a list of ids.
 */
function deliveryDedupeKey(parentId: number, projects: Project[]): string {
    const ids = projects
        .map((project) => project.id)
        .sort((a, b) => a - b)
        .join(',');
    return `project-delivery:${parentId}:${createHash('sha256').update(ids).digest('hex').slice(0, 32)}`;
}
