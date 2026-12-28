import { composeProjectDelivery, DeliveredProject } from './project-mail';

/**
 * What a parent actually reads. E14/S4.
 *
 * Asserted without a queue or a database behind it, which is the reason these are plain functions —
 * the same split as E12's daily reminder.
 */

function project(overrides: Partial<DeliveredProject> = {}): DeliveredProject {
    return {
        childFirstName: 'Andrei',
        title: 'Robotul care evită obstacole',
        ...overrides,
    };
}

describe('composeProjectDelivery', () => {
    it('names the child and the work, and never links to storage', () => {
        const mail = composeProjectDelivery('Maria', [project()]);

        expect(mail.subject).toContain('Andrei');
        expect(mail.bodyText).toContain('Robotul care evită obstacole');
        // The one thing that must never appear: a storage URL. E14 attaches the thumbnail precisely
        // so that no long-lived link to a child's work exists anywhere.
        expect(mail.bodyText).not.toContain('amazonaws');
        expect(mail.bodyText).not.toContain('X-Amz-Signature');
    });

    it('covers two children of the same parent in one message', () => {
        // E17/S6's anti-burst rule. Being triggered by a human pressing a button is not a loophole
        // through it: a parent with two children in the same send gets one email, with both.
        const mail = composeProjectDelivery('Maria', [project(), project({ childFirstName: 'Ioana', title: 'Jocul cu labirint' })]);

        expect(mail.subject).toContain('Andrei');
        expect(mail.subject).toContain('Ioana');
        expect(mail.bodyText).toContain('Robotul care evită obstacole');
        expect(mail.bodyText).toContain('Jocul cu labirint');
    });

    it('references an attached thumbnail as cid, and only when there is one', () => {
        const withPicture = composeProjectDelivery('Maria', [project({ contentId: 'proiect-41' })]);
        const without = composeProjectDelivery('Maria', [project()]);

        expect(withPicture.bodyHtml).toContain('cid:proiect-41');
        // A `cid:` with no attachment behind it renders as a broken image, which is worse than a
        // line of text — so the reference is absent rather than dangling.
        expect(without.bodyHtml).not.toContain('cid:');
    });

    it('escapes a title that came off a network share', () => {
        // The title defaults to a file name, and the share is writable from every machine in the
        // school. An unescaped one would be markup in a parent's mail client.
        const mail = composeProjectDelivery('Maria', [project({ title: '<img src=x onerror=alert(1)>' })]);

        expect(mail.bodyHtml).not.toContain('<img src=x');
        expect(mail.bodyHtml).toContain('&lt;img src=x');
    });

    it('says nothing about what was learned, because there is no curriculum to say it from', () => {
        // E10 is out of MVP. The absence is a decision: the email works with a picture, a title and a
        // way in, and the line appears when modules exist.
        const mail = composeProjectDelivery('Maria', [project()]);

        expect(mail.bodyText).not.toContain('Ce s-a învățat');
    });

    it('prints the address of work saved as a link', () => {
        const mail = composeProjectDelivery('Maria', [project({ links: ['https://scratch.mit.edu/projects/1?a=1&b=2'] })]);

        expect(mail.bodyText).toContain('https://scratch.mit.edu/projects/1?a=1&b=2');
        expect(mail.bodyHtml).toContain('href="https://scratch.mit.edu/projects/1?a=1&amp;b=2"');
    });

    it('asks a parent to write for a file only when one was left out', () => {
        expect(composeProjectDelivery('Maria', [project()]).bodyText).not.toContain('scrie-ne și ți-l trimitem');
        expect(composeProjectDelivery('Maria', [project({ fileLeftOut: true })]).bodyText).toContain('scrie-ne și ți-l trimitem');
    });

    it("tells the parent how to say a document is not their child's", () => {
        const mail = composeProjectDelivery('Maria', [project()]);

        expect(mail.bodyText).toContain('spune-ne');
    });
});
