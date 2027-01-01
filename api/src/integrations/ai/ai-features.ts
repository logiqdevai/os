import { ModuleKey } from 'generated/prisma';
import { AiFeatureDefinition } from './interfaces/ai-features.interface';

/**
 * AI feature catalog: every place the product calls the organization's AI provider has a key here, and every AI call
 * names its key (OrgAiService, generateOrgAiObject, typesafeJudge), so AiUsageEvent rows can be grouped by feature.
 * Keys are stored in AiUsageEvent.feature: rename one only together with a migration that updates the stored rows.
 */
export const AI_FEATURES = {
    'assistant.chat': { module: null, label: 'AI assistant', description: 'Turns of the in-app AI assistant chat, including the tools it calls.' },

    'automation.ai_step': { module: ModuleKey.AUTOMATION, label: 'Automation AI step', description: 'AI steps in automation rules: summarize, classify, extract, translate, write.' },
    'automation.ai_agent': { module: ModuleKey.AUTOMATION, label: 'Automation AI agent', description: 'Turns of AI agents that run inside automation rules and call tools.' },

    'boards.diagram': { module: ModuleKey.BOARDS, label: 'Board diagrams', description: 'Diagrams generated on a board from a prompt.' },
    'boards.wireframe': { module: ModuleKey.BOARDS, label: 'Board wireframes', description: 'Wireframes generated on a board from a prompt.' },
    'boards.stickies': { module: ModuleKey.BOARDS, label: 'Board sticky notes', description: 'Sticky-note ideas generated on a board.' },
    'boards.summarize': { module: ModuleKey.BOARDS, label: 'Board summaries', description: 'Summaries of the notes on a board.' },
    'boards.ask': { module: ModuleKey.BOARDS, label: 'Ask a board', description: 'Questions answered from a board\'s content.' },

    'communications.generate': { module: ModuleKey.COMMUNICATION, label: 'Email & campaign writing', description: 'AI-written emails, subject lines, rewrites and translations in Campaigns.' },

    'contracts.review': { module: ModuleKey.CONTRACTS, label: 'Contract review', description: 'AI review of a contract version: risky clauses and missing terms.' },
    'contracts.extract_obligations': { module: ModuleKey.CONTRACTS, label: 'Contract obligations', description: 'Obligations and deadlines extracted from a contract version.' },

    'docs.index': { module: ModuleKey.BUSINESS_DOCS, label: 'Docs search index', description: 'Embeddings of Docs pages for semantic search and Q&A.' },
    'docs.ask': { module: ModuleKey.BUSINESS_DOCS, label: 'Ask Docs', description: 'Questions answered from Docs pages (search embedding and answer).' },
    'docs.search': { module: ModuleKey.BUSINESS_DOCS, label: 'Docs semantic search', description: 'Embeddings of Docs search queries, matched by meaning against the indexed pages.' },

    'ledger.categorize': { module: ModuleKey.INCOME_EXPENSE, label: 'Expense categorization', description: 'Categories suggested for uncategorized income and expense records.' },
    'ledger.invoice_extract': { module: ModuleKey.INCOME_EXPENSE, label: 'Invoice import', description: 'Data read from uploaded supplier invoices and receipts.' },

    'messaging.draft_work_item': { module: ModuleKey.MESSAGING, label: 'Task from message', description: 'Tasks and tickets drafted from a chat message.' },

    'projects.status_update': { module: ModuleKey.PROJECTS, label: 'Project status updates', description: 'Project status updates drafted from recent activity.' },

    'proposals.generate': { module: ModuleKey.PROPOSALS, label: 'Proposal writing', description: 'Proposal sections written from a brief.' },

    'support.agent_answer': { module: ModuleKey.SUPPORT, label: 'Support AI agent', description: 'Answers the support AI agent sends to customers on its own.' },
    'support.agent_suggestion': { module: ModuleKey.SUPPORT, label: 'Support AI agent drafts', description: 'Answers the support AI agent drafts for a person to approve.' },
    'support.reply_suggestion': { module: ModuleKey.SUPPORT, label: 'Suggested replies', description: 'Reply suggestions for support agents.' },
    'support.knowledge_index': { module: ModuleKey.SUPPORT, label: 'Help article index', description: 'Embeddings of published help-center articles for semantic search and the support AI.' },
    'support.knowledge_search': { module: ModuleKey.SUPPORT, label: 'Help article retrieval', description: 'Embeddings of questions matched by meaning against help-center articles (suggested replies, AI agent, search).' },
    'support.summarize': { module: ModuleKey.SUPPORT, label: 'Conversation summaries', description: 'Summaries of support conversations.' },
    'support.draft_work_item': { module: ModuleKey.SUPPORT, label: 'Task from conversation', description: 'Tasks and tickets drafted from a support conversation.' },
    'support.work_detection': { module: ModuleKey.SUPPORT, label: 'Work detection', description: 'Incoming support messages checked for work to do (task or ticket), with a draft.' },

    'tasks.release_notes': { module: ModuleKey.TASKS, label: 'Release notes', description: 'Release notes drafted from the tasks in a release.' },
} as const satisfies Record<string, AiFeatureDefinition>;

export type AiFeatureKey = keyof typeof AI_FEATURES;

export const AI_FEATURE_KEYS = Object.keys(AI_FEATURES) as AiFeatureKey[];
