import { Prisma } from 'generated/prisma';

export type RequestForPdf = Prisma.SignatureRequestGetPayload<{
    include: {
        contract: true;
        contract_version: true;
        signers: { include: { consent_text: { select: { version: true } } } };
        events: { include: { signer: { select: { name: true } } } };
    };
}>;
