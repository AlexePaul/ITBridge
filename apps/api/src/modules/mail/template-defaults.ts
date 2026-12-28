/**
 * The default wording of every template — E17/S2.
 *
 * In code, next to the variables each template understands and the sample data the preview uses.
 * The database holds only what the school has edited (`MailTemplate`); anything not edited renders
 * from here. The texts themselves are the ones `account-mail.ts` used to interpolate directly —
 * same sentences, with `{{placeholders}}` where the values went.
 *
 * Romanian bodies, per the standing exception: parents read these. Identifiers stay English.
 */

import { htmlFrame, linkBlock, paragraph, SIGNATURE } from './mail-frame';
import { TemplateFields } from './template-render';

export interface TemplateDefinition extends TemplateFields {
    key: string;
    /** What the admin screen calls it. */
    name: string;
    /** One sentence on when the message goes out. */
    description: string;
    /** The variables the template understands, with what each one holds. */
    variables: { name: string; description: string }[];
    /** What the preview renders with. Realistic, obviously fake. */
    sampleData: Record<string, string>;
}

export const TEMPLATE_DEFAULTS: readonly TemplateDefinition[] = [
    {
        key: 'publication-consent-granted',
        name: 'Acordul pentru lucrările copilului',
        description:
            'Pleacă atunci când se consemnează acordul ca lucrările unui copil să apară în materialele școlii (E07 S2). E confirmarea pe care o păstrează familia.',
        variables: [
            { name: 'firstName', description: 'Prenumele părintelui' },
            { name: 'childFirstName', description: 'Prenumele copilului' },
            { name: 'grantedOn', description: 'Ziua acordului, în cuvinte' },
            { name: 'recordedBy', description: 'Cine l-a consemnat' },
            { name: 'contactUrl', description: 'Pagina de contact a școlii' },
        ],
        sampleData: {
            firstName: 'Ana',
            childFirstName: 'Matei',
            grantedOn: '25 septembrie 2026',
            recordedBy: 'de birou, la cererea ta',
            contactUrl: 'https://itbridgeschool.com/contact',
        },
        subject: 'Acordul pentru lucrările făcute de {{childFirstName}}',
        bodyText: [
            'Bună, {{firstName}}!',
            '',
            'Pe {{grantedOn}} s-a consemnat, {{recordedBy}}, acordul ca lucrările făcute de {{childFirstName}} la curs să poată apărea în materialele școlii: pe site, pe paginile școlii din rețelele sociale și în prezentări.',
            '',
            'Lângă o lucrare apar cel mult prenumele, inițiala numelui și vârsta. Nu fotografiem copiii — doar ecranul sau lucrarea.',
            '',
            'Îl poți retrage oricând, scriindu-ne:',
            '{{contactUrl}}',
            '',
            'Dacă nu tu l-ai dat, scrie-ne și îl retragem.',
            '',
            SIGNATURE,
        ].join('\n'),
        bodyHtml: htmlFrame(
            [
                paragraph('Bună, {{firstName}}!'),
                paragraph(
                    'Pe {{grantedOn}} s-a consemnat, {{recordedBy}}, acordul ca lucrările făcute de {{childFirstName}} la curs să poată apărea în materialele școlii: pe site, pe paginile școlii din rețelele sociale și în prezentări.',
                ),
                paragraph('Lângă o lucrare apar cel mult prenumele, inițiala numelui și vârsta. Nu fotografiem copiii — doar ecranul sau lucrarea.'),
                paragraph('Îl poți retrage oricând, scriindu-ne:'),
                linkBlock('contactUrl'),
                paragraph('Dacă nu tu l-ai dat, scrie-ne și îl retragem.'),
            ].join('\n'),
        ),
    },
    {
        key: 'publication-consent-revoked',
        name: 'Retragerea acordului pentru lucrările copilului',
        description: 'Pleacă atunci când se consemnează retragerea acordului pentru lucrările unui copil (E07 S2).',
        variables: [
            { name: 'firstName', description: 'Prenumele părintelui' },
            { name: 'childFirstName', description: 'Prenumele copilului' },
            { name: 'revokedOn', description: 'Ziua retragerii, în cuvinte' },
            { name: 'recordedBy', description: 'Cine a consemnat-o' },
            { name: 'contactUrl', description: 'Pagina de contact a școlii' },
        ],
        sampleData: {
            firstName: 'Ana',
            childFirstName: 'Matei',
            revokedOn: '25 septembrie 2026',
            recordedBy: 'de birou, la cererea ta',
            contactUrl: 'https://itbridgeschool.com/contact',
        },
        subject: 'Acordul pentru lucrările făcute de {{childFirstName}} a fost retras',
        bodyText: [
            'Bună, {{firstName}}!',
            '',
            'Pe {{revokedOn}} s-a consemnat, {{recordedBy}}, retragerea acordului pentru lucrările făcute de {{childFirstName}}.',
            '',
            'De acum nu le mai folosim în niciun material nou, iar ce publicasem deja pe site sau pe paginile noastre din rețelele sociale scoatem. Biroul a fost anunțat.',
            '',
            'Lucrările ajung la tine în continuare, ca până acum. Poți da acordul din nou oricând, scriindu-ne:',
            '{{contactUrl}}',
            '',
            SIGNATURE,
        ].join('\n'),
        bodyHtml: htmlFrame(
            [
                paragraph('Bună, {{firstName}}!'),
                paragraph('Pe {{revokedOn}} s-a consemnat, {{recordedBy}}, retragerea acordului pentru lucrările făcute de {{childFirstName}}.'),
                paragraph(
                    'De acum nu le mai folosim în niciun material nou, iar ce publicasem deja pe site sau pe paginile noastre din rețelele sociale scoatem. Biroul a fost anunțat.',
                ),
                paragraph('Lucrările ajung la tine în continuare, ca până acum. Poți da acordul din nou oricând, scriindu-ne:'),
                linkBlock('contactUrl'),
            ].join('\n'),
        ),
    },
    {
        key: 'publication-consent-revoked-office',
        name: 'Acord retras pentru lucrări (intern)',
        description:
            'Mesajul intern către birou când o familie retrage acordul pentru lucrările unui copil: ce era publicat trebuie scos de mână (E07 S2). Singurul destinatar e școala.',
        variables: [
            { name: 'childName', description: 'Numele complet al copilului' },
            { name: 'familyName', description: 'Numele complet al părintelui' },
            { name: 'grantedOn', description: 'Ziua din care era în vigoare acordul' },
            { name: 'revokedOn', description: 'Ziua retragerii' },
            { name: 'recordedBy', description: 'Cine a consemnat retragerea' },
            { name: 'familyUrl', description: 'Pagina familiei, pe partea de admin' },
        ],
        sampleData: {
            childName: 'Matei Popescu',
            familyName: 'Ana Popescu',
            grantedOn: '1 septembrie 2026',
            revokedOn: '25 septembrie 2026',
            recordedBy: 'de birou',
            familyUrl: 'https://app.itbridgeschool.com/admin/profiles/12',
        },
        subject: 'Acord retras: lucrările făcute de {{childName}}',
        bodyText: [
            '{{familyName}} a retras acordul pentru lucrările făcute de {{childName}}, pe {{revokedOn}} ({{recordedBy}}). Acordul era în vigoare din {{grantedOn}}.',
            '',
            'De acum lucrările nu se mai folosesc în niciun material nou. Ce e deja publicat trebuie scos:',
            '- de pe site, dacă vreuna e în galeria unei pagini de curs;',
            '- de pe paginile școlii din rețelele sociale;',
            '- din prezentările și materialele încă netipărite.',
            '',
            'Platforma nu poate scoate nimic de acolo singură: site-ul public nu citește din ea, iar paginile din rețelele sociale sunt în afara ei.',
            '',
            'Familia:',
            '{{familyUrl}}',
            '',
            'Mesaj automat.',
        ].join('\n'),
        // Internal message — text is the whole point, nobody styles a to-do.
        bodyHtml: null,
    },
    {
        key: 'absence-replacement',
        name: 'Mutare la altă grupă',
        description:
            'Pleacă în momentul în care biroul mută copilul, nu seara și nu automat. Spune un singur lucru, cel pe care familia nu-l știe: unde și când să aducă copilul în locul orei pierdute.',
        variables: [
            { name: 'firstName', description: 'Prenumele părintelui' },
            { name: 'childName', description: 'Prenumele copilului mutat' },
            { name: 'missed', description: 'Ora pierdută — zi și oră, în cuvinte' },
            { name: 'replacement', description: 'Ora de înlocuire — grupă, zi, oră și adresă' },
            {
                name: 'portalNote',
                description: 'Propoziția dinaintea linkului',
            },
            { name: 'portalUrl', description: 'Pagina de contact a școlii' },
        ],
        sampleData: {
            firstName: 'Ana',
            childName: 'Maria',
            missed: 'miercuri, 9 septembrie, ora 16:00',
            replacement: 'grupa Python, joi, 10 septembrie, ora 18:00, la Drumul Taberei (Strada Valea Oltului 73, București)',
            portalNote: 'Pentru orice întrebare, ne găsești aici:',
            portalUrl: 'https://itbridgeschool.com/contact',
        },
        subject: 'Ora de recuperare a lui {{childName}}',
        bodyText: [
            'Bună, {{firstName}}!',
            '',
            'Ne-ai anunțat din timp că {{childName}} nu ajunge la ora de {{missed}}. În locul ei, {{childName}} vine la:',
            '',
            '{{replacement}}',
            '',
            'Nu trebuie să confirmi nimic — vă așteptăm acolo. {{portalNote}}',
            '',
            '{{portalUrl}}',
            '',
            'Dacă ora asta nu se potrivește, sună-ne și căutăm alta în aceeași săptămână.',
            '',
            SIGNATURE,
        ].join('\n'),
        bodyHtml: htmlFrame(
            [
                paragraph('Bună, {{firstName}}!'),
                paragraph('Ne-ai anunțat din timp că {{childName}} nu ajunge la ora de {{missed}}. În locul ei, {{childName}} vine la:'),
                paragraph('{{replacement}}'),
                paragraph('Nu trebuie să confirmi nimic — vă așteptăm acolo. {{portalNote}}'),
                linkBlock('portalUrl'),
                paragraph('Dacă ora asta nu se potrivește, sună-ne și căutăm alta în aceeași săptămână.'),
            ].join('\n'),
        ),
    },
    {
        key: 'invoice-issued',
        name: 'Factura lunii a fost emisă',
        description:
            'Pleacă o dată pentru fiecare factură cu ceva de plată (termenii §11.2 și §13): la emitere, iar când facturile vin din SmartBill, în clipa în care factura fiscală are număr. O lună fără plată nu primește mesaj.',
        variables: [
            { name: 'firstName', description: 'Prenumele părintelui' },
            { name: 'month', description: 'Luna facturată, în cuvinte' },
            { name: 'amount', description: 'Suma de plată: restul, dacă o parte s-a plătit deja până să plece mesajul' },
            { name: 'dueOn', description: 'Ultima zi de plată, în cuvinte' },
            {
                name: 'paymentInstructions',
                description: 'Cum se plătește: numerar la școală și, dacă e configurat, contul pentru transfer, cu ce se scrie la detalii',
            },
            {
                name: 'portalNote',
                description: 'Propoziția dinaintea linkului',
            },
            { name: 'portalUrl', description: 'Pagina facturii: PDF-ul și datele de plată, fără cont' },
            { name: 'officeEmail', description: 'Adresa biroului' },
        ],
        sampleData: {
            firstName: 'Ana',
            month: 'martie',
            amount: '350 lei',
            dueOn: '15 aprilie',
            paymentInstructions:
                'Poți plăti în numerar, la școală, sau prin transfer bancar în contul RO49 AAAA 1B31 0075 9384 0000, Banca Exemplu, beneficiar IT Bridge School SRL; la detaliile plății scrie factura ITB 0042.',
            portalNote: 'Factura în PDF și datele de plată:',
            portalUrl: 'https://itbridgeschool.com/invoices/3f2a9c1d-7b1e-4c58-9a36-0d5e8f1b2c47',
            officeEmail: 'office@itbridgeschool.com',
        },
        subject: 'Factura pe {{month}}',
        bodyText: [
            'Bună, {{firstName}}!',
            '',
            'Factura pe {{month}} e gata: {{amount}}, de plătit până pe {{dueOn}}.',
            '',
            '{{paymentInstructions}}',
            '',
            '{{portalNote}}',
            '{{portalUrl}}',
            '',
            'Dacă ceva nu se potrivește — numărul de ședințe, o reducere —, scrie-ne la {{officeEmail}} și lămurim.',
            '',
            SIGNATURE,
        ].join('\n'),
        bodyHtml: htmlFrame(
            [
                paragraph('Bună, {{firstName}}!'),
                paragraph('Factura pe {{month}} e gata: <strong>{{amount}}</strong>, de plătit până pe {{dueOn}}.'),
                paragraph('{{paymentInstructions}}'),
                paragraph('{{portalNote}} <a href="{{portalUrl}}">{{portalUrl}}</a>'),
                paragraph('Dacă ceva nu se potrivește — numărul de ședințe, o reducere —, scrie-ne la {{officeEmail}} și lămurim.'),
            ].join('\n'),
        ),
    },
    {
        key: 'payment-due-soon',
        name: 'Factura se apropie de scadență',
        description: 'Pleacă cu trei zile înainte de termen, către o familie care nu a plătit încă. E o amintire, nu o somație.',
        variables: [
            { name: 'firstName', description: 'Prenumele părintelui' },
            { name: 'month', description: 'Luna facturată, în cuvinte' },
            { name: 'amount', description: 'Cât e de plată' },
            { name: 'dueOn', description: 'Ultima zi, în cuvinte' },
            { name: 'officeEmail', description: 'Adresa biroului' },
            { name: 'portalNote', description: 'Propoziția dinaintea linkului' },
            { name: 'portalUrl', description: 'Pagina facturii: PDF-ul și datele de plată, fără cont' },
        ],
        sampleData: {
            firstName: 'Ana',
            month: 'martie',
            amount: '350 lei',
            dueOn: '15 martie',
            officeEmail: 'office@itbridgeschool.com',
            portalNote: 'Factura în PDF și datele de plată:',
            portalUrl: 'https://itbridgeschool.com/invoices/3f2a9c1d-7b1e-4c58-9a36-0d5e8f1b2c47',
        },
        subject: 'Factura pe {{month}}',
        bodyText: [
            'Bună, {{firstName}}!',
            '',
            'O amintire prietenoasă: factura pe {{month}}, {{amount}}, are termen până pe {{dueOn}}.',
            '',
            '{{portalNote}}',
            '{{portalUrl}}',
            '',
            'Dacă ai plătit deja în ultimele zile, mesajul ăsta s-a încrucișat cu plata ta — ignoră-l.',
            'Dacă e ceva de lămurit, scrie-ne la {{officeEmail}} și rezolvăm.',
            '',
            SIGNATURE,
        ].join('\n'),
        bodyHtml: htmlFrame(
            [
                paragraph('Bună, {{firstName}}!'),
                paragraph('O amintire prietenoasă: factura pe {{month}}, <strong>{{amount}}</strong>, are termen până pe {{dueOn}}.'),
                paragraph('{{portalNote}}'),
                linkBlock('portalUrl'),
                paragraph('Dacă ai plătit deja în ultimele zile, mesajul ăsta s-a încrucișat cu plata ta — ignoră-l.'),
                paragraph('Dacă e ceva de lămurit, scrie-ne la {{officeEmail}} și rezolvăm.'),
            ].join('\n'),
        ),
    },
    {
        key: 'payment-overdue',
        name: 'Factura a depășit termenul',
        description: 'Pleacă după termen, la intervale. Tonul rămâne al unei școli care vorbește cu un părinte, nu al unui creditor.',
        variables: [
            { name: 'firstName', description: 'Prenumele părintelui' },
            { name: 'month', description: 'Luna facturată, în cuvinte' },
            { name: 'amount', description: 'Cât a rămas de plată' },
            { name: 'dueOn', description: 'Termenul care a trecut' },
            { name: 'officeEmail', description: 'Adresa biroului' },
            { name: 'portalNote', description: 'Propoziția dinaintea linkului' },
            { name: 'portalUrl', description: 'Pagina facturii: PDF-ul și datele de plată, fără cont' },
        ],
        sampleData: {
            firstName: 'Ana',
            month: 'martie',
            amount: '350 lei',
            dueOn: '15 martie',
            officeEmail: 'office@itbridgeschool.com',
            portalNote: 'Factura în PDF și datele de plată:',
            portalUrl: 'https://itbridgeschool.com/invoices/3f2a9c1d-7b1e-4c58-9a36-0d5e8f1b2c47',
        },
        subject: 'Factura pe {{month}} a rămas neachitată',
        bodyText: [
            'Bună, {{firstName}}!',
            '',
            'Factura pe {{month}} avea termen pe {{dueOn}} și încă figurează neachitată la noi:',
            '{{amount}}.',
            '',
            '{{portalNote}}',
            '{{portalUrl}}',
            '',
            'Se întâmplă, și de obicei e o scăpare, nu altceva. Dacă ai plătit și nu am înregistrat noi,',
            'spune-ne și verificăm — nu vrem să te căutăm degeaba.',
            '',
            'Dacă e o perioadă mai grea, scrie-ne la {{officeEmail}}. Preferăm să știm și să găsim o',
            'soluție împreună decât să nu mai vină copilul la ore.',
            '',
            SIGNATURE,
        ].join('\n'),
        bodyHtml: htmlFrame(
            [
                paragraph('Bună, {{firstName}}!'),
                paragraph('Factura pe {{month}} avea termen pe {{dueOn}} și încă figurează neachitată la noi: <strong>{{amount}}</strong>.'),
                paragraph('{{portalNote}}'),
                linkBlock('portalUrl'),
                paragraph(
                    'Se întâmplă, și de obicei e o scăpare, nu altceva. Dacă ai plătit și nu am înregistrat noi, spune-ne și verificăm — nu vrem să te căutăm degeaba.',
                ),
                paragraph(
                    'Dacă e o perioadă mai grea, scrie-ne la {{officeEmail}}. Preferăm să știm și să găsim o soluție împreună decât să nu mai vină copilul la ore.',
                ),
            ].join('\n'),
        ),
    },
    {
        key: 'payment-received',
        name: 'Am primit plata, factura e achitată',
        description: 'Pleacă în clipa în care o încasare acoperă factura. Confirmarea că banii au ajuns și că nu mai e nimic de plată.',
        variables: [
            { name: 'firstName', description: 'Prenumele părintelui' },
            { name: 'month', description: 'Luna facturată, în cuvinte' },
            { name: 'amount', description: 'Cât s-a încasat acum' },
            { name: 'paidOn', description: 'Ziua în care au intrat banii, în cuvinte' },
            { name: 'officeEmail', description: 'Adresa biroului' },
            {
                name: 'portalNote',
                description: 'Propoziția dinaintea linkului',
            },
            { name: 'portalUrl', description: 'Pagina facturii, fără cont' },
        ],
        sampleData: {
            firstName: 'Ana',
            month: 'martie',
            amount: '350 lei',
            paidOn: '5 martie',
            officeEmail: 'office@itbridgeschool.com',
            portalNote: 'Factura în PDF:',
            portalUrl: 'https://itbridgeschool.com/invoices/3f2a9c1d-7b1e-4c58-9a36-0d5e8f1b2c47',
        },
        subject: 'Am primit plata pentru {{month}}',
        bodyText: [
            'Bună, {{firstName}}!',
            '',
            'Am înregistrat {{amount}} pe {{paidOn}}. Factura pe {{month}} e achitată integral —',
            'nu mai ai nimic de plată pe ea.',
            '',
            '{{portalNote}}',
            '{{portalUrl}}',
            '',
            'Dacă cifrele nu se potrivesc cu ce ai plătit tu, scrie-ne la {{officeEmail}} și verificăm.',
            '',
            SIGNATURE,
        ].join('\n'),
        bodyHtml: htmlFrame(
            [
                paragraph('Bună, {{firstName}}!'),
                paragraph(
                    'Am înregistrat <strong>{{amount}}</strong> pe {{paidOn}}. Factura pe {{month}} e achitată integral — nu mai ai nimic de plată pe ea.',
                ),
                paragraph('{{portalNote}}'),
                linkBlock('portalUrl'),
                paragraph('Dacă cifrele nu se potrivesc cu ce ai plătit tu, scrie-ne la {{officeEmail}} și verificăm.'),
            ].join('\n'),
        ),
    },
    {
        key: 'payment-received-partial',
        name: 'Am primit plata, mai rămâne o parte',
        description: 'Aceeași confirmare, când încasarea nu acoperă toată factura. Spune cât a rămas, ca familia să nu afle din următorul memento.',
        variables: [
            { name: 'firstName', description: 'Prenumele părintelui' },
            { name: 'month', description: 'Luna facturată, în cuvinte' },
            { name: 'amount', description: 'Cât s-a încasat acum' },
            { name: 'paidOn', description: 'Ziua în care au intrat banii, în cuvinte' },
            { name: 'outstanding', description: 'Cât a rămas de plată după această încasare' },
            { name: 'officeEmail', description: 'Adresa biroului' },
            {
                name: 'portalNote',
                description: 'Propoziția dinaintea linkului',
            },
            { name: 'portalUrl', description: 'Pagina facturii, fără cont' },
        ],
        sampleData: {
            firstName: 'Ana',
            month: 'martie',
            amount: '200 lei',
            paidOn: '5 martie',
            outstanding: '150 lei',
            officeEmail: 'office@itbridgeschool.com',
            portalNote: 'Factura în PDF:',
            portalUrl: 'https://itbridgeschool.com/invoices/3f2a9c1d-7b1e-4c58-9a36-0d5e8f1b2c47',
        },
        subject: 'Am primit plata pentru {{month}}',
        bodyText: [
            'Bună, {{firstName}}!',
            '',
            'Am înregistrat {{amount}} pe {{paidOn}}, mulțumim. Pe factura din {{month}} mai rămân',
            '{{outstanding}}.',
            '',
            'Nu e nimic de făcut acum dacă așa ați stabilit. Dacă ai plătit mai mult și noi am',
            'înregistrat mai puțin, scrie-ne la {{officeEmail}} și verificăm.',
            '',
            '{{portalNote}}',
            '{{portalUrl}}',
            '',
            SIGNATURE,
        ].join('\n'),
        bodyHtml: htmlFrame(
            [
                paragraph('Bună, {{firstName}}!'),
                paragraph(
                    'Am înregistrat <strong>{{amount}}</strong> pe {{paidOn}}, mulțumim. Pe factura din {{month}} mai rămân <strong>{{outstanding}}</strong>.',
                ),
                paragraph(
                    'Nu e nimic de făcut acum dacă așa ați stabilit. Dacă ai plătit mai mult și noi am înregistrat mai puțin, scrie-ne la {{officeEmail}} și verificăm.',
                ),
                paragraph('{{portalNote}}'),
                linkBlock('portalUrl'),
            ].join('\n'),
        ),
    },
    {
        key: 'class-cancelled',
        name: 'Ora a fost anulată',
        description: 'Pleacă în clipa în care un admin anulează o ședință, către părinții copiilor din grupă și ai celor mutați acolo pentru săptămâna aceea.',
        variables: [
            { name: 'firstName', description: 'Prenumele părintelui' },
            { name: 'groupName', description: 'Numele grupei' },
            { name: 'date', description: 'Ziua orei anulate, în cuvinte' },
            { name: 'time', description: 'Ora la care ar fi început' },
            { name: 'reason', description: 'Motivul, așa cum l-a scris adminul' },
            {
                name: 'makeUpNote',
                description: 'Ce urmează: pentru grupă, că ora nu se facturează; pentru un copil mutat aici pe o săptămână, că școala îi caută altă oră',
            },
            {
                name: 'portalNote',
                description: 'Propoziția dinaintea linkului',
            },
            {
                name: 'portalUrl',
                description: 'Pagina de contact a școlii',
            },
        ],
        // What the group reads. The recovery credit this sample used to promise — "programează din
        // portal în următoarele 30 de zile" — was retired in E12/S4, and the editor's preview is the
        // one place an admin reads this message before a family does.
        sampleData: {
            firstName: 'Ana',
            groupName: 'Scratch începători',
            date: '12 martie',
            time: '16:00',
            reason: 'profesorul este bolnav',
            makeUpNote: 'Ora nu se facturează — plata e pe ședință ținută, deci luna aceasta va fi cu o ședință mai mică.',
            portalNote: 'Pentru orice întrebare, ne găsești aici:',
            portalUrl: 'https://itbridgeschool.com/contact',
        },
        subject: 'Ora din {{date}} a fost anulată — {{groupName}}',
        bodyText: [
            'Bună, {{firstName}}!',
            '',
            'Ora de la grupa {{groupName}}, programată {{date}} la {{time}}, nu se mai ține. Motivul:',
            '{{reason}}.',
            '',
            '{{makeUpNote}}',
            '',
            '{{portalNote}}',
            '',
            '{{portalUrl}}',
            '',
            SIGNATURE,
        ].join('\n'),
        bodyHtml: htmlFrame(
            [
                paragraph('Bună, {{firstName}}!'),
                paragraph('Ora de la grupa <strong>{{groupName}}</strong>, programată {{date}} la {{time}}, nu se mai ține. Motivul: {{reason}}.'),
                paragraph('{{makeUpNote}}'),
                paragraph('{{portalNote}}'),
                linkBlock('portalUrl'),
            ].join('\n'),
        ),
    },
    {
        key: 'class-moved',
        name: 'Ora a fost mutată',
        description: 'Pleacă atunci când o ședință își schimbă ziua, ora sau sala, către părinții grupei.',
        variables: [
            { name: 'firstName', description: 'Prenumele părintelui' },
            { name: 'groupName', description: 'Numele grupei' },
            { name: 'fromWhen', description: 'Ziua, ora și sala de dinainte' },
            { name: 'toWhen', description: 'Ziua și ora nouă' },
            { name: 'room', description: 'Sala și locația unde se ține' },
            { name: 'reason', description: 'Motivul, așa cum l-a scris adminul' },
            {
                name: 'portalNote',
                description: 'Propoziția dinaintea linkului',
            },
            { name: 'portalUrl', description: 'Pagina de contact a școlii' },
        ],
        sampleData: {
            firstName: 'Ana',
            groupName: 'Scratch începători',
            fromWhen: '12 martie, ora 16:00, Sala 1 — Sediul Titan',
            toWhen: '14 martie, ora 17:00',
            room: 'Sala 2 — Sediul Titan',
            reason: 'sala este ocupată de o evaluare',
            portalNote: 'Pentru orice întrebare, ne găsești aici:',
            portalUrl: 'https://itbridgeschool.com/contact',
        },
        subject: 'Ora de la {{groupName}} se mută pe {{toWhen}}',
        bodyText: [
            'Bună, {{firstName}}!',
            '',
            'Ora de la grupa {{groupName}} se mută.',
            '',
            'Era: {{fromWhen}}',
            'Devine: {{toWhen}}',
            'Sala: {{room}}',
            '',
            'Motivul: {{reason}}.',
            '',
            '{{portalNote}}',
            '',
            '{{portalUrl}}',
            '',
            SIGNATURE,
        ].join('\n'),
        bodyHtml: htmlFrame(
            [
                paragraph('Bună, {{firstName}}!'),
                paragraph('Ora de la grupa <strong>{{groupName}}</strong> se mută.'),
                paragraph('Era: {{fromWhen}}<br />Devine: <strong>{{toWhen}}</strong><br />Sala: {{room}}'),
                paragraph('Motivul: {{reason}}.'),
                paragraph('{{portalNote}}'),
                linkBlock('portalUrl'),
            ].join('\n'),
        ),
    },
    {
        key: 'class-reinstated',
        name: 'Ora anulată se ține totuși',
        description: 'Pleacă atunci când o ședință anulată e reactivată — familia a fost anunțată că nu se ține, deci trebuie anunțată și că se ține.',
        variables: [
            { name: 'firstName', description: 'Prenumele părintelui' },
            { name: 'groupName', description: 'Numele grupei' },
            { name: 'date', description: 'Ziua orei, în cuvinte' },
            { name: 'time', description: 'Ora la care începe' },
            {
                name: 'portalNote',
                description: 'Propoziția dinaintea linkului',
            },
            { name: 'portalUrl', description: 'Pagina de contact a școlii' },
        ],
        sampleData: {
            firstName: 'Ana',
            groupName: 'Scratch începători',
            date: '12 martie',
            time: '16:00',
            portalNote: 'Pentru orice întrebare, ne găsești aici:',
            portalUrl: 'https://itbridgeschool.com/contact',
        },
        subject: 'Ora din {{date}} se ține totuși — {{groupName}}',
        bodyText: [
            'Bună, {{firstName}}!',
            '',
            'Revenim cu o veste bună: ora de la grupa {{groupName}} din {{date}}, ora {{time}}, se ține',
            'totuși. Vă așteptăm, ca de obicei.',
            '',
            '{{portalNote}}',
            '',
            '{{portalUrl}}',
            '',
            SIGNATURE,
        ].join('\n'),
        bodyHtml: htmlFrame(
            [
                paragraph('Bună, {{firstName}}!'),
                paragraph(
                    'Revenim cu o veste bună: ora de la grupa <strong>{{groupName}}</strong> din {{date}}, ora {{time}}, se ține totuși. Vă așteptăm, ca de obicei.',
                ),
                paragraph('{{portalNote}}'),
                linkBlock('portalUrl'),
            ].join('\n'),
        ),
    },
    {
        key: 'group-schedule-changed',
        name: 'Grupa își schimbă programul',
        description:
            'Pleacă o singură dată către fiecare familie a grupei, atunci când grupa se mută pe altă zi, altă oră sau în altă sală și orele ei viitoare se mută odată cu ea.',
        variables: [
            { name: 'firstName', description: 'Prenumele părintelui' },
            { name: 'groupName', description: 'Numele grupei' },
            { name: 'fromSlot', description: 'Ziua, ora și sala de până acum' },
            { name: 'toSlot', description: 'Ziua, ora și sala de acum încolo' },
            { name: 'firstDate', description: 'Prima oră ținută după programul nou, în cuvinte' },
            {
                name: 'portalNote',
                description: 'Propoziția dinaintea linkului',
            },
            { name: 'portalUrl', description: 'Pagina de contact a școlii' },
        ],
        sampleData: {
            firstName: 'Ana',
            groupName: 'Scratch începători',
            fromSlot: 'luni, 16:00–17:30, Sala 1 — Sediul Titan',
            toSlot: 'miercuri, 17:00–18:30, Sala 2 — Sediul Titan',
            firstDate: '14 octombrie',
            portalNote: 'Pentru orice întrebare, ne găsești aici:',
            portalUrl: 'https://itbridgeschool.com/contact',
        },
        subject: 'Grupa {{groupName}} își schimbă programul',
        bodyText: [
            'Bună, {{firstName}}!',
            '',
            'Grupa {{groupName}} își schimbă programul.',
            '',
            'Era: {{fromSlot}}',
            'Devine: {{toSlot}}',
            '',
            'Prima oră după programul nou e pe {{firstDate}}. {{portalNote}}',
            '',
            '{{portalUrl}}',
            '',
            SIGNATURE,
        ].join('\n'),
        bodyHtml: htmlFrame(
            [
                paragraph('Bună, {{firstName}}!'),
                paragraph('Grupa <strong>{{groupName}}</strong> își schimbă programul.'),
                paragraph('Era: {{fromSlot}}<br>Devine: <strong>{{toSlot}}</strong>'),
                paragraph('Prima oră după programul nou e pe {{firstDate}}. {{portalNote}}'),
                linkBlock('portalUrl'),
            ].join('\n'),
        ),
    },
];

export const TEMPLATE_KEYS = TEMPLATE_DEFAULTS.map((template) => template.key);

export function templateDefault(key: string): TemplateDefinition | undefined {
    return TEMPLATE_DEFAULTS.find((template) => template.key === key);
}
