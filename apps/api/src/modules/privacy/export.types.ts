/**
 * The shape of a family's export — E07 S4.
 *
 * **Romanian keys, on purpose.** The rest of the codebase is English and stays that way; this
 * document is not code, it is the answer a family receives to "ce date țineți despre copilul meu".
 * GDPR art. 15 wants it intelligible to them, so the field names are the ones they would use — the
 * same rule that puts the interface strings, the e-mails and the PDFs in Romanian.
 */
export interface FamilyExport {
    generatedAt: string;
    parinte: {
        nume: string;
        email: string | null;
        telefon: string | null;
        adresa: string | null;
        contactDeUrgenta: { nume: string; relatie: string | null; telefon: string | null } | null;
        relatie: string | null;
        celalaltParinte: {
            prenume: string | null;
            nume: string | null;
            telefon: string | null;
            email: string | null;
            relatie: string | null;
            primesteMesajele: boolean;
        } | null;
        /** Cum apare familia pe facturile din SmartBill. */
        clientSmartBill: { nume: string; adresa: string; localitate: string; judet: string } | null;
        acceptaComunicariComerciale: boolean;
        retrasaLa: string | null;
    };
    cont: {
        utilizator: string;
        rol: string;
        creatLa: string | null;
        emailConfirmatLa: string | null;
        stareAprobare: string;
        /** The day the school decided, approval or rejection alike — it was `aprobatLa`, which a rejected family misread. */
        deciziaLa: string | null;
        /**
         * The office's note on a rejection. Never in the email and never on a screen of the portal,
         * but it is a note about the family, and this file is everything the school holds about it
         * (GDPR art. 15) — the portal says so, and so does the rejection form.
         */
        motivRespingere: string | null;
        /** Terms §14: since when the account is suspended, `null` when it is not. */
        suspendatLa: string | null;
        /** The reason the family was mailed with the suspension. */
        motivSuspendare: string | null;
    } | null;
    copii: ExportedChild[];
    facturi: {
        luna: string;
        suma: number;
        emisaLa: string | null;
        stare: string;
        facturaFiscala: { serie: string; numar: string; emisaLa: string | null; pdf: string | null } | null;
        plati: ExportedPayment[];
    }[];
    sumeStabilite: { luna: string; suma: number }[];
    /** Money on the school's statement from an account that pays only for this family, not recorded on an invoice. */
    incasariNeinregistrate: ExportedStatementLine[];
    reduceri: { nume: string; tip: string; valoare: number; luna: string }[];
    solicitari: {
        stare: string;
        sursa: string;
        copil: string;
        dataNasteriiCopilului: string | null;
        experienta: string | null;
        probaTinutaLa: string | null;
        creatLa: string | null;
        /** What the office wrote while working the enquiry — a note about the family, so theirs to read. */
        noteleBiroului: string | null;
        /** Why the enquiry ended without an enrolment, as the office wrote it. */
        motivulInchiderii: string | null;
        /** The day the office meant to call again. */
        urmatorulPasLa: string | null;
    }[];
    /** Subject and delivery only. The body is the school's text, and the family already has it. */
    mesajePrimite: { subiect: string; trimisLa: string | null; stare: string }[];
    /** No token, ever: what a family may want is that a session existed and from what device. */
    autentificari: { inceputa: string | null; expiraLa: string | null; revocataLa: string | null; dispozitiv: string | null }[];
    confirmariDeEmail: { adresa: string; trimisLa: string | null; deschisLa: string | null }[];
    resetariDeParola: { adresa: string; cerutLa: string | null; folositLa: string | null }[];
    /** Links sent to create an account on this family (E11 S2) — when, to where, and whether one was. */
    linkuriDeCont: { adresa: string; trimisLa: string | null; folositLa: string | null }[];
    documenteAcceptate: { document: string; versiune: string; acceptatLa: string | null }[];
}

export interface ExportedPayment {
    suma: number;
    metoda: string;
    stare: string;
    data: string | null;
    referinta: string | null;
    chitantaFiscala: string | null;
    /**
     * The line of the school's bank statement the payment was recorded from — E16/S8 — as the bank
     * wrote it: who sent the money and what they wrote with it. `null` for a payment typed in by hand.
     */
    dinExtras: ExportedStatementLine | null;
}

export interface ExportedStatementLine {
    data: string | null;
    suma: number;
    platitor: string | null;
    contPlatitor: string | null;
    detalii: string;
    referintaBanca: string | null;
}

export interface ExportedChild {
    nume: string;
    dataNasterii: string | null;
    inregistratLa: string | null;
    grupa: string | null;
    locatie: string | null;
    inscrieri: {
        grupa: string | null;
        stare: string;
        de: string | null;
        pana: string | null;
        motivIesire: string | null;
        contractSemnatLa: string | null;
    }[];
    listaDeAsteptare: {
        grupa: string | null;
        stare: string;
        cerutLa: string | null;
        oferitLa: string | null;
        raspunsPanaLa: string | null;
        nota: string | null;
    }[];
    prezente: { data: string | null; grupa: string | null; prezent: boolean; tip: string }[];
    absenteAnuntate: {
        data: string | null;
        motiv: string | null;
        inTermen: boolean;
        anuntatLa: string | null;
        /** The class the office moved the child to that week (E12 S4), or `null` without one. */
        mutatLa: { data: string | null; ora: string | null; grupa: string | null } | null;
    }[];
    corecturiDeSedinte: { luna: string; sedinte: number; motiv: string | null }[];
    proiecte: {
        titlu: string;
        descriere: string | null;
        realizatLa: string | null;
        stare: string;
        trimisLa: string | null;
        trimisLaAdresa: string | null;
        fisiere: string[];
        legaturi: { eticheta: string; adresa: string }[];
    }[];
    /**
     * Work received from the share that the office has not checked yet — counted, never described.
     * Until somebody looks, a file in this child's folder may be another child's (E14 S7), and its
     * title is often the other child's name.
     */
    proiecteInVerificare: number;
    /** E07/S2. `portal` means the family gave it; `office` means the school wrote it down for them. */
    acorduriPentruLucrari: {
        scop: string;
        versiuneaTextului: string;
        datLa: string | null;
        datPrin: string;
        retrasLa: string | null;
        retrasPrin: string | null;
    }[];
}
