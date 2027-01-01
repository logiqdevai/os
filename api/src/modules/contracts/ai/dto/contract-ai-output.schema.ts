import { z } from 'zod';
import { ContractAiFindingKind, ContractObligationType, ContractRiskLevel } from 'generated/prisma';

/** What the model returns for a contract review and for obligation extraction. */
export const ReviewOutputSchema = z.object({
    findings: z.array(z.object({
        section_key: z.string().nullable().describe('Key of the section the finding points at, or null for missing clauses'),
        kind: z.nativeEnum(ContractAiFindingKind),
        severity: z.nativeEnum(ContractRiskLevel),
        message: z.string().max(500),
        recommendation: z.string().max(1000),
        confidence: z.number().min(0).max(1),
    })).max(25),
    risk: z.object({
        score: z.number().int().min(0).max(100),
        level: z.nativeEnum(ContractRiskLevel),
        factors: z.array(z.object({ factor: z.string().max(120), points: z.number().int().min(0).max(100), note: z.string().max(300) })).max(10),
    }),
});

export const ExtractOutputSchema = z.object({
    obligations: z.array(z.object({
        section_key: z.string().nullable(),
        type: z.nativeEnum(ContractObligationType),
        title: z.string().max(200),
        description: z.string().max(1000),
        responsible_side: z.enum(['AGENCY', 'CUSTOMER', 'BOTH', 'UNKNOWN']),
        due_date: z.string().nullable().describe('YYYY-MM-DD when the text gives a date, else null'),
        frequency: z.enum(['none', 'weekly', 'monthly', 'quarterly', 'annual']),
        confidence: z.number().min(0).max(1),
    })).max(40),
});
