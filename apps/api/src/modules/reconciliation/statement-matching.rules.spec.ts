import { InvoiceFiscalStatus } from 'src/entities/invoice.entity';
import { paymentReference } from 'src/modules/invoice/payment-reference';
import {
    isHistory,
    namesInvoice,
    normalizeText,
    suggestMatch as judge,
    suggestMatches,
    type KnownFamily,
    type MatchContext,
    type OpenInvoice,
    type StatementLineForMatching,
} from './statement-matching.rules';

/** Which invoice a statement line pays — E16/S8. */
describe('statement matching', () => {
    /** The references the email prints, from the function that prints them — not a copy of their shape. */
    const fiscal = (fiscalNumber: string) => paymentReference({ id: 0, fiscalSeries: 'ITB', fiscalNumber, fiscalStatus: InvoiceFiscalStatus.ISSUED }, 'live');
    const platform = (id: number) => paymentReference({ id, fiscalSeries: null, fiscalNumber: null, fiscalStatus: null }, 'off');

    const invoice = (overrides: Omit<Partial<OpenInvoice>, 'family'> & { family?: Partial<OpenInvoice['family']> } = {}): OpenInvoice => {
        const { family, ...rest } = overrides;
        return {
            invoiceId: 1,
            monthIssued: '2026-10',
            issuedOn: '2026-10-31',
            outstanding: 350,
            reference: fiscal('0041'),
            ...rest,
            family: { parentId: 10, firstName: 'Ana', lastName: 'Popescu', ...family },
        };
    };

    /** The families of the open invoices, with nothing else known about them. */
    const familiesOf = (open: OpenInvoice[]): KnownFamily[] =>
        [...new Map(open.map(({ family }) => [family.parentId, family])).values()].map(({ parentId, firstName, lastName }) => ({
            parentId,
            parents: [{ firstName, lastName }],
            children: [],
            firstInvoiceOn: '2026-10-31',
        }));
    const contextOf = (open: OpenInvoice[], more: Partial<MatchContext> = {}): MatchContext => ({
        open,
        settled: [],
        typed: [],
        families: familiesOf(open),
        accounts: new Map(),
        ...more,
    });
    const line = (overrides: Partial<StatementLineForMatching>): StatementLineForMatching => ({
        bookedOn: '2026-11-05',
        amount: 350,
        description: '',
        counterparty: null,
        payerIban: null,
        ...overrides,
    });
    const suggestMatch = (overrides: Partial<StatementLineForMatching>, open: OpenInvoice[], more: Partial<MatchContext> = {}) =>
        judge(line(overrides), contextOf(open, more));

    describe('namesInvoice', () => {
        it('knows the reference however the family typed it', () => {
            for (const typed of ['plata ITB 0041', 'ITB0041', 'itb-41', 'Factura ITB 41.', 'ITB/0041 octombrie']) {
                expect(namesInvoice(normalizeText(typed), 'ITB', '0041')).toBe(true);
            }
        });

        it('does not take another number for it', () => {
            expect(namesInvoice(normalizeText('ITB 410'), 'ITB', '0041')).toBe(false);
            expect(namesInvoice(normalizeText('ITB 1041'), 'ITB', '0041')).toBe(false);
            expect(namesInvoice(normalizeText('XITB 41'), 'ITB', '0041')).toBe(false);
        });
    });

    describe('suggestMatch', () => {
        it('matches by the fiscal reference, whoever paid', () => {
            const open = [invoice(), invoice({ invoiceId: 2, reference: fiscal('0042'), family: { parentId: 11, lastName: 'Ionescu' } })];

            expect(suggestMatch({ amount: 350, description: 'plata ITB 0042', counterparty: 'BUNICA MARIA' }, open)).toEqual({
                invoiceId: 2,
                confidence: 'reference',
                sure: true,
                overpays: false,
                coveredByEarlierLines: false,
                alreadyTyped: false,
            });
        });

        /**
         * SmartBill off — stage today: no fiscal number, and the invoice email asks the family to write
         * the platform's own ("la detaliile plății scrie factura nr. 28"). A line that does as it was
         * told is as sure as one quoting a fiscal number; it used to fall back to name and sum.
         */
        it("matches by the platform's reference as the email printed it, whoever paid", () => {
            const open = [
                invoice({ invoiceId: 28, reference: platform(28) }),
                invoice({ invoiceId: 29, reference: platform(29), family: { parentId: 11, lastName: 'Ionescu' } }),
            ];

            expect(suggestMatch({ amount: 350, description: `plata ${platform(29)!.text} octombrie`, counterparty: 'BUNICA MARIA' }, open)).toEqual({
                invoiceId: 29,
                confidence: 'reference',
                sure: true,
                overpays: false,
                coveredByEarlierLines: false,
                alreadyTyped: false,
            });
        });

        it("knows the platform's reference however the family typed it", () => {
            const open = [invoice({ invoiceId: 28, reference: platform(28) })];

            for (const typed of ['Factura nr.28', 'factura nr 028', 'c/v FACTURA NR. 28.', 'factura nr: 28 octombrie']) {
                expect(suggestMatch({ amount: 350, description: typed, counterparty: null }, open)).toMatchObject({ invoiceId: 28, confidence: 'reference' });
            }
        });

        // "nr. 28" alone is a flat, a contract, an order: the words the email printed are the reference.
        it('does not take a bare number, or a different shape, for the platform reference', () => {
            const open = [invoice({ invoiceId: 28, reference: platform(28) })];

            for (const typed of ['plata 28', 'nr. 28', 'factura 28', 'apartament nr 28', 'factura nr. 280', 'factura nr. 128']) {
                expect(suggestMatch({ amount: 350, description: typed, counterparty: null }, open)).toBeNull();
            }
        });

        // Live, before SmartBill's number: nobody was told "factura nr. 28", and another family's
        // fiscal ITB 0028 is what a line writing that most likely means.
        it('does not match an invoice that has no reference yet', () => {
            const open = [invoice({ invoiceId: 28, reference: null })];

            expect(suggestMatch({ amount: 350, description: 'factura nr. 28', counterparty: null }, open)).toBeNull();
        });

        /**
         * Review of 27 September 2026: October issued before `live` stays open as invoice 28, while
         * November's is SmartBill's ITB 0028 for another family. "Factura nr. 0028" — the series
         * left out — was matched as sure to the platform's 28, and one press recorded Popescu's
         * money on Ionescu's invoice.
         */
        it('leaves the platform number to a person while an open fiscal invoice has the same number', () => {
            const open = [
                invoice({ invoiceId: 28, reference: platform(28), family: { parentId: 11, lastName: 'Ionescu' } }),
                invoice({ invoiceId: 90, reference: fiscal('0028') }),
            ];

            for (const typed of ['Factura nr. 0028', 'factura nr. 28 ITB']) {
                expect(suggestMatch({ amount: 350, description: typed, counterparty: null }, open)).toBeNull();
            }
            // Without the lookalike, the platform reference is sure again.
            expect(suggestMatch({ amount: 350, description: 'factura nr. 28', counterparty: null }, [open[0]])).toMatchObject({
                invoiceId: 28,
                confidence: 'reference',
            });
        });

        it('says when a referenced line pays more than is left', () => {
            expect(suggestMatch({ amount: 700, description: 'ITB 41', counterparty: null }, [invoice()])).toMatchObject({ overpays: true });
        });

        // One transfer for two months: a person splits it.
        it('leaves a line naming two invoices to a person', () => {
            const open = [invoice(), invoice({ invoiceId: 2, reference: fiscal('0042') })];
            expect(suggestMatch({ amount: 700, description: 'ITB 41 si ITB 42', counterparty: null }, open)).toBeNull();
        });

        it('matches by the family name and the exact sum left when there is no reference', () => {
            expect(suggestMatch({ amount: 350, description: 'plata cursuri', counterparty: 'POPESCU ANA' }, [invoice()])).toEqual({
                invoiceId: 1,
                confidence: 'name',
                sure: true,
                overpays: false,
                coveredByEarlierLines: false,
                alreadyTyped: false,
            });
        });

        it('only proposes by a whole name when the sum fits nothing, and never by a last name', () => {
            expect(suggestMatch({ amount: 300, description: 'plata cursuri', counterparty: 'POPESCU ANA' }, [invoice()])).toMatchObject({ sure: false });
            expect(suggestMatch({ amount: 300, description: 'plata cursuri', counterparty: 'POPESCU' }, [invoice()])).toBeNull();
        });

        it('needs the first name when two families share the last one', () => {
            const open = [invoice(), invoice({ invoiceId: 2, family: { parentId: 11, firstName: 'Mihai', lastName: 'Popescu' } })];

            expect(suggestMatch({ amount: 350, description: '', counterparty: 'POPESCU' }, open)).toBeNull();
            expect(suggestMatch({ amount: 350, description: '', counterparty: 'POPESCU MIHAI' }, open)).toMatchObject({ invoiceId: 2, confidence: 'name' });
        });

        it('reads names without diacritics as the bank writes them', () => {
            const open = [invoice({ family: { firstName: 'Ștefan', lastName: 'Țăranu' } })];
            expect(suggestMatch({ amount: 350, description: '', counterparty: 'TARANU STEFAN' }, open)).toMatchObject({ confidence: 'name' });
        });
    });

    describe('names', () => {
        const family: KnownFamily = {
            parentId: 10,
            parents: [
                { firstName: 'Ana Maria', lastName: 'Popescu' },
                { firstName: 'Dan', lastName: 'Georgescu' },
            ],
            children: [{ firstName: 'Ilinca', lastName: 'Georgescu' }],
            firstInvoiceOn: '2026-10-31',
        };
        const other: KnownFamily = { ...family, parentId: 11, parents: [{ firstName: 'Ion', lastName: 'Ionescu' }], children: [] };
        const by = (overrides: Partial<StatementLineForMatching>) => suggestMatch(overrides, [invoice()], { families: [family, other] });

        it('knows the family by the mother, the father or the child', () => {
            for (const named of [
                { counterparty: 'GEORGESCU DAN' },
                { counterparty: 'DNA POPESCU MARIA' },
                { counterparty: 'BUNICA', description: 'curs Ilinca Georgescu' },
            ]) {
                expect(by(named)).toMatchObject({ invoiceId: 1, confidence: 'name', sure: true });
            }
        });

        it('never by a first name alone, and by a last name alone only as a proposal', () => {
            expect(by({ counterparty: 'BUNICA', description: 'curs Ilinca' })).toBeNull();
            expect(by({ counterparty: 'POPESCU VASILE' })).toMatchObject({ confidence: 'name', sure: false });
        });

        it('leaves to a person a line that names another month', () => {
            expect(by({ counterparty: 'GEORGESCU DAN', description: 'septembrie' })).toMatchObject({ sure: false });
            expect(by({ counterparty: 'GEORGESCU DAN', description: 'octombrie' })).toMatchObject({ sure: true });
        });

        it('pays the oldest of two months of the same sum', () => {
            const open = [invoice({ invoiceId: 2, monthIssued: '2026-11' }), invoice()];
            expect(suggestMatch({ counterparty: 'GEORGESCU DAN' }, open, { families: [family] })).toMatchObject({ invoiceId: 1 });
        });
    });

    describe('a known account', () => {
        const iban = 'RO49AAAA1B31007593840000';
        const ana = invoice();
        const anaNext = invoice({ invoiceId: 2, monthIssued: '2026-11', reference: fiscal('0051') });
        const ion = invoice({ invoiceId: 3, reference: fiscal('0042'), family: { parentId: 11, firstName: 'Ion', lastName: 'Ionescu' } });
        const accounts = new Map([[iban, [10]]]);
        const from = (overrides: Partial<StatementLineForMatching>, open = [ana, anaNext, ion], more: Partial<MatchContext> = {}) =>
            suggestMatch({ payerIban: iban, ...overrides }, open, { accounts, ...more });

        it('pays the oldest invoice of the sum, whoever the name says', () => {
            expect(from({ counterparty: 'BUNICA' })).toEqual({
                invoiceId: 1,
                confidence: 'account',
                sure: true,
                overpays: false,
                coveredByEarlierLines: false,
                alreadyTyped: false,
            });
        });

        it('takes less than a leu apart for the same sum, and a leu for another', () => {
            expect(from({ amount: 350.99 })).toMatchObject({ sure: true, overpays: false });
            expect(from({ amount: 349.01 })).toMatchObject({ sure: true });
            expect(from({ amount: 349 })).toMatchObject({ invoiceId: 1, sure: false });
            expect(from({ amount: 351 })).toMatchObject({ invoiceId: 1, sure: false, overpays: true });
        });

        it('prefers its own invoice named in the details, unless the sum does not fit that one', () => {
            expect(from({ description: 'ITB 51' })).toMatchObject({ invoiceId: 2, sure: true });
            const partlyPaid = { ...ana, outstanding: 100 };
            expect(from({ description: 'ITB 41' }, [partlyPaid, anaNext])).toMatchObject({ invoiceId: 2, sure: true });
        });

        it("asks when the details name another family's invoice or child", () => {
            expect(from({ description: 'ITB 42' })).toMatchObject({ sure: false });
            const families = familiesOf([ana, ion]).map((family) =>
                family.parentId === 11 ? { ...family, children: [{ firstName: 'Matei', lastName: 'Ionescu' }] } : family,
            );
            expect(from({ description: 'Matei Ionescu' }, undefined, { families })).toMatchObject({ sure: false });
        });

        it('asks when the details name both an own child and another family’s', () => {
            const families = familiesOf([ana, ion]).map((family) => ({
                ...family,
                children: [family.parentId === 11 ? { firstName: 'Matei', lastName: 'Ionescu' } : { firstName: 'Ilinca', lastName: 'Popescu' }],
            }));
            expect(from({ description: 'Ilinca Popescu' }, undefined, { families })).toMatchObject({ sure: true });
            expect(from({ description: 'Ilinca Popescu si Matei Ionescu' }, undefined, { families })).toMatchObject({ sure: false });
        });

        it("asks when the details quote another family's settled invoice, and not for an old number of its own", () => {
            expect(from({ description: 'ITB 30' }, undefined, { settled: [{ parentId: 11, reference: fiscal('0030') }] })).toMatchObject({ sure: false });
            expect(from({ description: 'ITB 30' }, undefined, { settled: [{ parentId: 10, reference: fiscal('0030') }] })).toMatchObject({ sure: true });
        });

        it('pays the month the details name, and asks when that one is not open', () => {
            expect(from({ description: 'curs noiembrie' })).toMatchObject({ invoiceId: 2, sure: true });
            expect(from({ description: 'NOV.' })).toMatchObject({ invoiceId: 2, sure: true });
            expect(from({ description: 'septembrie' })).toMatchObject({ invoiceId: 1, sure: false });
        });

        it('asks when the money arrived before the invoice was issued', () => {
            const later = { ...anaNext, issuedOn: '2026-11-30' };
            expect(from({ bookedOn: '2026-11-05' }, [later])).toMatchObject({ invoiceId: 2, sure: false });
            expect(from({ bookedOn: '2026-11-30' }, [later])).toMatchObject({ invoiceId: 2, sure: true });
        });

        it('asks when the office already typed in the same transfer', () => {
            const typed = (date: string, amount = 350) => ({ typed: [{ parentId: 10, amount, date }] });
            expect(from({}, undefined, typed('2026-11-02'))).toMatchObject({ sure: false, alreadyTyped: true });
            expect(from({}, undefined, typed('2026-10-05'))).toMatchObject({ sure: true, alreadyTyped: false });
            expect(from({}, undefined, typed('2026-11-02', 200))).toMatchObject({ sure: true });
        });

        it('asks when the account paid for two families', () => {
            const shared = new Map([[iban, [10, 11]]]);
            expect(from({ counterparty: 'POPESCU ANA' }, undefined, { accounts: shared })).toMatchObject({ invoiceId: 1, confidence: 'name', sure: false });
            expect(from({ counterparty: 'FIRMA' }, undefined, { accounts: shared })).toBeNull();
        });
    });

    describe('money older than the first invoice', () => {
        const families = [
            { ...familiesOf([invoice()])[0], firstInvoiceOn: '2026-10-31' },
            { ...familiesOf([invoice({ family: { parentId: 11, firstName: 'Ion', lastName: 'Ionescu' } })])[0], firstInvoiceOn: '2026-11-30' },
        ];
        const context = contextOf([], { families });

        it('is history, by family when the line says whose it is', () => {
            expect(isHistory(line({ bookedOn: '2026-10-30' }), context)).toBe(true);
            expect(isHistory(line({ bookedOn: '2026-10-31' }), context)).toBe(false);
            expect(isHistory(line({ bookedOn: '2026-11-05', counterparty: 'IONESCU ION' }), context)).toBe(true);
            expect(isHistory(line({ bookedOn: '2026-11-05', counterparty: 'POPESCU ANA' }), context)).toBe(false);
            expect(isHistory(line({}), contextOf([]))).toBe(true);
        });

        it('is never proposed on a newer invoice', () => {
            const open = [invoice({ family: { parentId: 11, firstName: 'Ion', lastName: 'Ionescu' } })];
            expect(suggestMatch({ counterparty: 'IONESCU ION', description: 'ITB 41' }, open, { families })).toBeNull();
        });
    });

    describe('suggestMatches', () => {
        const arrives = (id: number, bookedOn: string, amount: number, overrides: Partial<StatementLineForMatching> = {}) => ({
            id,
            ...line({ bookedOn, amount, description: 'ITB 41', ...overrides }),
        });
        const judgeAll = (lines: ReturnType<typeof arrives>[], open = [invoice()], more: Partial<MatchContext> = {}) =>
            suggestMatches(lines, contextOf(open, more));

        it('lets the first of two lines citing one invoice through, and leaves the second to a person', () => {
            const judged = judgeAll([arrives(2, '2026-11-05', 350), arrives(1, '2026-11-03', 350)]);

            expect(judged.get(1)).toMatchObject({ sure: true, overpays: false });
            // And says why: the line above covers the rest, which is not "this amount is too big".
            expect(judged.get(2)).toMatchObject({ sure: false, overpays: true, coveredByEarlierLines: true });
        });

        it('tells an overpayment on its own from one the lines above caused', () => {
            expect(judgeAll([arrives(1, '2026-11-03', 400)]).get(1)).toMatchObject({ overpays: true, coveredByEarlierLines: false });
        });

        it('lets partial payments through while together they fit, and stops the one that does not', () => {
            const judged = judgeAll([arrives(1, '2026-11-03', 200), arrives(2, '2026-11-04', 150), arrives(3, '2026-11-05', 0.01)]);

            expect([1, 2, 3].map((id) => judged.get(id)?.overpays)).toEqual([false, false, true]);
        });

        it('orders by the day the money arrived, then by line, whatever order the page shows', () => {
            const judged = judgeAll([arrives(9, '2026-11-03', 350), arrives(4, '2026-11-03', 350)]);

            expect(judged.get(4)?.sure).toBe(true);
            expect(judged.get(9)?.sure).toBe(false);
        });

        it('settles two months with two payments from one account, the oldest first', () => {
            const iban = 'RO49AAAA1B31007593840000';
            const open = [invoice(), invoice({ invoiceId: 2, monthIssued: '2026-11' })];
            const judged = judgeAll(
                [arrives(1, '2026-12-03', 350, { payerIban: iban, description: '' }), arrives(2, '2026-12-04', 350, { payerIban: iban, description: '' })],
                open,
                { accounts: new Map([[iban, [10]]]) },
            );

            expect([judged.get(1)?.invoiceId, judged.get(2)?.invoiceId]).toEqual([1, 2]);
        });
    });
});
