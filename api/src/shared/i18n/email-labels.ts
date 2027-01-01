import { documentLanguage } from './document-labels';

/**
 * Wording of customer-facing emails (proposals, and any other module that writes to a customer about a document) in the
 * document's own language (`Proposal.language`, `Contract.language`), never in the UI language of the sender. Same
 * languages and fallback as `document-labels.ts` (unknown → English). Fill `{name}` placeholders with `fillLabel`.
 *
 * Add a language: copy `en`, translate every value, add it to `EMAIL_LABELS` (and to `DOCUMENT_LABELS`).
 * Add a module: add its keys to `en` with a comment heading, then to every language (the type makes them required).
 */
const en = {
    // shared
    greeting: 'Hello {name},',
    greeting_generic: 'Hello,',
    ignore_if_not_you: 'If you did not ask for this, you can ignore this email.',
    // proposals
    proposal_subject: 'Proposal {number}: {title}',
    proposal_message: '{organization} sent you the proposal "{title}". It is valid until {date}.',
    proposal_view: 'View proposal',
    proposal_code_subject: 'Your code for proposal {number}',
    proposal_code_body: 'Your verification code is {code}. It expires in 10 minutes.',
    proposal_reminder_subject_tomorrow: 'Reminder: proposal {number} expires tomorrow',
    proposal_reminder_subject_days: 'Reminder: proposal {number} expires in {days} days',
    proposal_reminder_body: 'This is a friendly reminder that the proposal "{title}" from {organization} is valid until {date}.',
    proposal_reminder_open: 'Open the proposal',
    proposal_reply_hint: 'If you have questions, reply to this email or leave a comment on the proposal.',
};
export type EmailLabels = typeof en;

const el: EmailLabels = {
    greeting: 'Γεια σας {name},',
    greeting_generic: 'Γεια σας,',
    ignore_if_not_you: 'Αν δεν το ζητήσατε εσείς, αγνοήστε αυτό το email.',
    proposal_subject: 'Προσφορά {number}: {title}',
    proposal_message: 'Η {organization} σας έστειλε την προσφορά «{title}». Ισχύει έως {date}.',
    proposal_view: 'Δείτε την προσφορά',
    proposal_code_subject: 'Ο κωδικός σας για την προσφορά {number}',
    proposal_code_body: 'Ο κωδικός επαλήθευσης είναι {code}. Λήγει σε 10 λεπτά.',
    proposal_reminder_subject_tomorrow: 'Υπενθύμιση: η προσφορά {number} λήγει αύριο',
    proposal_reminder_subject_days: 'Υπενθύμιση: η προσφορά {number} λήγει σε {days} ημέρες',
    proposal_reminder_body: 'Σας υπενθυμίζουμε ότι η προσφορά «{title}» της {organization} ισχύει έως {date}.',
    proposal_reminder_open: 'Ανοίξτε την προσφορά',
    proposal_reply_hint: 'Αν έχετε ερωτήσεις, απαντήστε σε αυτό το email ή αφήστε ένα σχόλιο στην προσφορά.',
};

const de: EmailLabels = {
    greeting: 'Hallo {name},',
    greeting_generic: 'Hallo,',
    ignore_if_not_you: 'Wenn Sie das nicht angefordert haben, können Sie diese E-Mail ignorieren.',
    proposal_subject: 'Angebot {number}: {title}',
    proposal_message: '{organization} hat Ihnen das Angebot „{title}“ gesendet. Es ist gültig bis {date}.',
    proposal_view: 'Angebot ansehen',
    proposal_code_subject: 'Ihr Code für Angebot {number}',
    proposal_code_body: 'Ihr Bestätigungscode lautet {code}. Er läuft in 10 Minuten ab.',
    proposal_reminder_subject_tomorrow: 'Erinnerung: Angebot {number} läuft morgen ab',
    proposal_reminder_subject_days: 'Erinnerung: Angebot {number} läuft in {days} Tagen ab',
    proposal_reminder_body: 'Eine freundliche Erinnerung: Das Angebot „{title}“ von {organization} ist gültig bis {date}.',
    proposal_reminder_open: 'Angebot öffnen',
    proposal_reply_hint: 'Bei Fragen antworten Sie auf diese E-Mail oder hinterlassen Sie einen Kommentar zum Angebot.',
};

const fr: EmailLabels = {
    greeting: 'Bonjour {name},',
    greeting_generic: 'Bonjour,',
    ignore_if_not_you: "Si vous n'avez rien demandé, ignorez cet e-mail.",
    proposal_subject: 'Proposition {number} : {title}',
    proposal_message: '{organization} vous a envoyé la proposition « {title} ». Elle est valable jusqu’au {date}.',
    proposal_view: 'Voir la proposition',
    proposal_code_subject: 'Votre code pour la proposition {number}',
    proposal_code_body: 'Votre code de vérification est {code}. Il expire dans 10 minutes.',
    proposal_reminder_subject_tomorrow: 'Rappel : la proposition {number} expire demain',
    proposal_reminder_subject_days: 'Rappel : la proposition {number} expire dans {days} jours',
    proposal_reminder_body: 'Petit rappel : la proposition « {title} » de {organization} est valable jusqu’au {date}.',
    proposal_reminder_open: 'Ouvrir la proposition',
    proposal_reply_hint: 'Pour toute question, répondez à cet e-mail ou laissez un commentaire sur la proposition.',
};

const es: EmailLabels = {
    greeting: 'Hola {name}:',
    greeting_generic: 'Hola:',
    ignore_if_not_you: 'Si no lo ha solicitado, ignore este correo.',
    proposal_subject: 'Propuesta {number}: {title}',
    proposal_message: '{organization} le ha enviado la propuesta «{title}». Es válida hasta el {date}.',
    proposal_view: 'Ver propuesta',
    proposal_code_subject: 'Su código para la propuesta {number}',
    proposal_code_body: 'Su código de verificación es {code}. Caduca en 10 minutos.',
    proposal_reminder_subject_tomorrow: 'Recordatorio: la propuesta {number} vence mañana',
    proposal_reminder_subject_days: 'Recordatorio: la propuesta {number} vence en {days} días',
    proposal_reminder_body: 'Le recordamos que la propuesta «{title}» de {organization} es válida hasta el {date}.',
    proposal_reminder_open: 'Abrir la propuesta',
    proposal_reply_hint: 'Si tiene preguntas, responda a este correo o deje un comentario en la propuesta.',
};

const it: EmailLabels = {
    greeting: 'Salve {name},',
    greeting_generic: 'Salve,',
    ignore_if_not_you: 'Se non lo hai richiesto, ignora questa email.',
    proposal_subject: 'Proposta {number}: {title}',
    proposal_message: '{organization} ti ha inviato la proposta «{title}». È valida fino al {date}.',
    proposal_view: 'Vedi la proposta',
    proposal_code_subject: 'Il tuo codice per la proposta {number}',
    proposal_code_body: 'Il tuo codice di verifica è {code}. Scade tra 10 minuti.',
    proposal_reminder_subject_tomorrow: 'Promemoria: la proposta {number} scade domani',
    proposal_reminder_subject_days: 'Promemoria: la proposta {number} scade tra {days} giorni',
    proposal_reminder_body: 'Ti ricordiamo che la proposta «{title}» di {organization} è valida fino al {date}.',
    proposal_reminder_open: 'Apri la proposta',
    proposal_reply_hint: 'Per domande, rispondi a questa email o lascia un commento sulla proposta.',
};

const pt: EmailLabels = {
    greeting: 'Olá {name},',
    greeting_generic: 'Olá,',
    ignore_if_not_you: 'Se não pediu isto, ignore este email.',
    proposal_subject: 'Proposta {number}: {title}',
    proposal_message: '{organization} enviou-lhe a proposta «{title}». É válida até {date}.',
    proposal_view: 'Ver proposta',
    proposal_code_subject: 'O seu código para a proposta {number}',
    proposal_code_body: 'O seu código de verificação é {code}. Expira em 10 minutos.',
    proposal_reminder_subject_tomorrow: 'Lembrete: a proposta {number} expira amanhã',
    proposal_reminder_subject_days: 'Lembrete: a proposta {number} expira em {days} dias',
    proposal_reminder_body: 'Lembramos que a proposta «{title}» de {organization} é válida até {date}.',
    proposal_reminder_open: 'Abrir a proposta',
    proposal_reply_hint: 'Se tiver perguntas, responda a este email ou deixe um comentário na proposta.',
};

const nl: EmailLabels = {
    greeting: 'Hallo {name},',
    greeting_generic: 'Hallo,',
    ignore_if_not_you: 'Heeft u dit niet aangevraagd, dan kunt u deze e-mail negeren.',
    proposal_subject: 'Offerte {number}: {title}',
    proposal_message: '{organization} heeft u de offerte "{title}" gestuurd. Deze is geldig tot {date}.',
    proposal_view: 'Offerte bekijken',
    proposal_code_subject: 'Uw code voor offerte {number}',
    proposal_code_body: 'Uw verificatiecode is {code}. Deze verloopt over 10 minuten.',
    proposal_reminder_subject_tomorrow: 'Herinnering: offerte {number} verloopt morgen',
    proposal_reminder_subject_days: 'Herinnering: offerte {number} verloopt over {days} dagen',
    proposal_reminder_body: 'Een vriendelijke herinnering dat de offerte "{title}" van {organization} geldig is tot {date}.',
    proposal_reminder_open: 'Offerte openen',
    proposal_reply_hint: 'Heeft u vragen? Beantwoord deze e-mail of laat een opmerking achter bij de offerte.',
};

export const EMAIL_LABELS: Record<string, EmailLabels> = { en, el, de, fr, es, it, pt, nl };

/** All fixed email wording in the document's language. */
export function emailLabels(language: string | null | undefined): EmailLabels {
    return EMAIL_LABELS[documentLanguage(language)] ?? en;
}
