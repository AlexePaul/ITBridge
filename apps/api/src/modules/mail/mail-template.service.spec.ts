import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { MailTemplateService } from './mail-template.service';
import { SIGNATURE } from './mail-frame';
import { MailTemplate } from 'src/entities/mail-template.entity';
import { createMockRepository, MockRepository, provideMockRepository } from 'src/testing/repository.mock';

describe('MailTemplateService', () => {
    let service: MailTemplateService;
    let repo: MockRepository;

    beforeEach(async () => {
        repo = createMockRepository();
        repo.find!.mockResolvedValue([]);
        repo.findOne!.mockResolvedValue(null);
        repo.create!.mockImplementation((row: unknown) => row);
        repo.save!.mockImplementation((row: unknown) => Promise.resolve(row));

        const module: TestingModule = await Test.createTestingModule({
            providers: [MailTemplateService, provideMockRepository(MailTemplate, repo)],
        }).compile();
        service = module.get(MailTemplateService);
    });

    describe('render', () => {
        it('renders the shipped default when the school has not edited', async () => {
            const mail = await service.render('payment-overdue', { firstName: 'Ana', month: 'martie' });

            expect(mail.subject).toBe('Factura pe martie a rămas neachitată');
            expect(mail.bodyText).toContain('Bună, Ana!');
            // The templates promise both variants; the parent-facing ones ship HTML.
            expect(mail.bodyHtml).toContain('Bună, Ana!');
        });

        it("the school's wording wins when a row exists", async () => {
            repo.findOne!.mockResolvedValue({ key: 'payment-overdue', subject: 'Salut, {{firstName}}', bodyText: 'Nou: {{month}}', bodyHtml: null });

            const mail = await service.render('payment-overdue', { firstName: 'Ana', month: 'martie' });

            expect(mail.subject).toBe('Salut, Ana');
            expect(mail.bodyHtml).toBeNull();
        });

        it('404s on a key the code never sends — an edit cannot invent a message type', async () => {
            await expect(service.render('newsletter', {})).rejects.toThrow(NotFoundException);
        });
    });

    describe('the editor', () => {
        it('list marks which templates the school touched', async () => {
            repo.find!.mockResolvedValue([{ key: 'class-reinstated', version: 3, updatedAt: new Date() }]);

            const list = await service.list();

            expect(list.find((row) => row.key === 'class-reinstated')).toMatchObject({ customized: true, version: 3 });
            expect(list.find((row) => row.key === 'payment-overdue')).toMatchObject({ customized: false, version: 1 });
        });

        it('get carries the default alongside, so the editor can show what revert restores', async () => {
            const detail = await service.get('payment-due-soon');
            expect(detail.default.subject).toBe(detail.subject);
            expect(detail.variables.map((variable) => variable.name)).toEqual([
                'firstName',
                'month',
                'amount',
                'dueOn',
                'officeEmail',
                'portalNote',
                'portalUrl',
            ]);
        });

        it('the first save writes version 2 — version 1 is the code', async () => {
            await service.save('class-reinstated', { subject: 'S', bodyText: 'B', bodyHtml: null });
            expect(repo.save).toHaveBeenCalledWith(expect.objectContaining({ version: 2 }));
        });

        it('a later save bumps what is there', async () => {
            const row = { key: 'class-reinstated', subject: 'S', bodyText: 'B', bodyHtml: null, version: 4 };
            repo.findOne!.mockResolvedValue(row);

            await service.save('class-reinstated', { subject: 'S2', bodyText: 'B2', bodyHtml: null });

            expect(row.version).toBe(5);
            expect(row.subject).toBe('S2');
        });

        /**
         * QA of 26 September 2026: editing "Corp text" left "Corp HTML" with the old wording, and
         * the HTML is what most mail clients show — the family read what the school had changed.
         */
        it('redraws the HTML from the new text when only the text was edited', async () => {
            const shipped = await service.get('class-reinstated');

            await service.save('class-reinstated', {
                subject: shipped.subject,
                bodyText: 'Bună, {{firstName}}!\n\nOra se <ține>.',
                bodyHtml: shipped.bodyHtml,
            });

            const [[row]] = repo.save!.mock.calls as [{ bodyHtml: string }][];
            expect(row.bodyHtml).toContain('Ora se &lt;ține&gt;.');
            expect(row.bodyHtml).toContain('{{firstName}}');
            expect(row.bodyHtml).not.toBe(shipped.bodyHtml);
        });

        // Review of 26 September 2026: the link came out as text a family had to copy.
        it('draws a link placeholder and a typed address as links in the redrawn HTML', async () => {
            const shipped = await service.get('class-reinstated');

            await service.save('class-reinstated', {
                subject: shipped.subject,
                bodyText: 'Detalii aici: {{portalUrl}}\n\nSau scrie-ne de pe https://itbridgeschool.com/contact.',
                bodyHtml: shipped.bodyHtml,
            });

            const [[row]] = repo.save!.mock.calls as [{ bodyHtml: string }][];
            expect(row.bodyHtml).toContain('Detalii aici: <a href="{{portalUrl}}" style="color:#7a4a2b;">{{portalUrl}}</a>');
            expect(row.bodyHtml).toContain('de pe <a href="https://itbridgeschool.com/contact" style="color:#7a4a2b;">https://itbridgeschool.com/contact</a>.');
        });

        // Review of 26 September 2026: a text that signed off its own way got the frame's closing
        // line after it, so the family read two signatures.
        it('signs the redrawn HTML once, the way the text signs', async () => {
            const shipped = await service.get('class-reinstated');

            await service.save('class-reinstated', {
                subject: shipped.subject,
                bodyText: 'Bună, {{firstName}}!\n\nOra se ține.\n\nMulțumim,\nMaria, de la secretariat',
                bodyHtml: shipped.bodyHtml,
            });
            await service.save('class-reinstated', {
                subject: shipped.subject,
                bodyText: `Bună, {{firstName}}!\n\nOra se ține.\n\n${SIGNATURE}`,
                bodyHtml: shipped.bodyHtml,
            });

            const [[ownSignOff], [usualSignOff]] = repo.save!.mock.calls as [{ bodyHtml: string }][];
            expect(ownSignOff.bodyHtml).toContain('Mulțumim,<br />Maria, de la secretariat');
            expect(ownSignOff.bodyHtml).not.toContain('Echipa IT Bridge School');
            expect(usualSignOff.bodyHtml.match(/Echipa IT Bridge School/g)).toHaveLength(1);
        });

        it('keeps the HTML the school wrote, and a text-only template text-only', async () => {
            const shipped = await service.get('class-reinstated');

            await service.save('class-reinstated', { subject: shipped.subject, bodyText: 'Text nou', bodyHtml: '<p>HTML nou</p>' });
            await service.save('class-reinstated', { subject: shipped.subject, bodyText: 'Text nou', bodyHtml: null });

            const rows = (repo.save!.mock.calls as [{ bodyHtml: string | null }][]).map(([row]) => row.bodyHtml);
            expect(rows).toEqual(['<p>HTML nou</p>', null]);
        });

        // Review of 26 September 2026: a text edit replaced HTML the school had written by hand in
        // an earlier save; and an earlier redraw is the platform's, so it follows the text again.
        it('keeps HTML the school wrote in an earlier save when only the text changes later', async () => {
            const shipped = await service.get('class-reinstated');
            repo.findOne!.mockResolvedValue({
                key: 'class-reinstated',
                subject: shipped.subject,
                bodyText: 'Text vechi',
                bodyHtml: '<p><b>HTML</b> scris de școală</p>',
                version: 3,
            });

            await service.save('class-reinstated', { subject: shipped.subject, bodyText: 'Text nou', bodyHtml: '<p><b>HTML</b> scris de școală</p>' });

            const [[row]] = repo.save!.mock.calls as [{ bodyHtml: string }][];
            expect(row.bodyHtml).toBe('<p><b>HTML</b> scris de școală</p>');
        });

        it('redraws an earlier redraw again, since the platform made it', async () => {
            const shipped = await service.get('class-reinstated');
            await service.save('class-reinstated', { subject: shipped.subject, bodyText: 'Text unu', bodyHtml: shipped.bodyHtml });
            const [[first]] = repo.save!.mock.calls as [{ bodyText: string; bodyHtml: string }][];
            repo.findOne!.mockResolvedValue({
                key: 'class-reinstated',
                subject: shipped.subject,
                bodyText: first.bodyText,
                bodyHtml: first.bodyHtml,
                version: 2,
            });

            await service.save('class-reinstated', { subject: shipped.subject, bodyText: 'Text doi', bodyHtml: first.bodyHtml });

            const second = (repo.save!.mock.calls as [{ bodyHtml: string }][])[1][0];
            expect(second.bodyHtml).toContain('Text doi');
            expect(second.bodyHtml).not.toContain('Text unu');
        });

        it('revert deletes the row — the default needs no restoring, it never left the code', async () => {
            await service.revert('class-reinstated');
            expect(repo.delete).toHaveBeenCalledWith({ key: 'class-reinstated' });
        });

        it('preview renders the unsaved draft with the sample data, so a typo is caught before saving', async () => {
            const preview = await service.preview('payment-overdue', { subject: 'Bine ai venit, {{firstName}}' });
            expect(preview.subject).toBe('Bine ai venit, Ana');
        });
    });
});
