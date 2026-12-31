import { PrismaService } from '@/core/databases/prisma/prisma.service';

/**
 * The organization's preferred support AI model (SupportSettings.ai_model, 13 §3): a model id of its AI connection's provider,
 * used for support replies, summaries, AI agent answers and work-item drafts. Null = the connection's default model.
 */
export async function supportAiModel(prisma: PrismaService, organizationId: string): Promise<string | null> {
    const s = await prisma.supportSettings.findUnique({ where: { organization_id: organizationId }, select: { ai_model: true } });
    return s?.ai_model?.trim() || null;
}
