import { AdminApiRoutes } from "./modules/admin.routes";
import { CrmApiRoutes } from "./modules/crm.routes";
import { ProjectsApiRoutes } from "./modules/projects.routes";
import { TasksApiRoutes } from "./modules/tasks.routes";
import { ContractsApiRoutes } from "./modules/contracts.routes";
import { TimeApiRoutes } from "./modules/time.routes";
import { PeopleApiRoutes } from "./modules/people.routes";
import { MessagingApiRoutes } from "./modules/messaging.routes";
import { ProposalsApiRoutes } from "./modules/proposals.routes";
import { CommunicationsApiRoutes } from "./modules/communications.routes";
import { AutomationApiRoutes } from "./modules/automation.routes";
import { DocsApiRoutes } from "./modules/docs.routes";
import { BoardsApiRoutes } from "./modules/boards.routes";
import { FilesApiRoutes } from "./modules/files.routes";
import { NotificationsApiRoutes } from "./modules/notifications.routes";
import { CalendarApiRoutes } from "./modules/calendar.routes";
import { BillingApiRoutes } from "./modules/billing.routes";
import { ExpensesApiRoutes } from "./modules/expenses.routes";
import { SupportApiRoutes } from "./modules/support.routes";
import { PortalApiRoutes } from "./modules/portal.routes";
import { GuideApiRoutes } from "./modules/guide.routes";
import { ApiReferenceApiRoutes } from "./modules/api-reference.routes";
import { AssistantApiRoutes } from "./modules/assistant.routes";
import { TrashApiRoutes } from "./modules/trash.routes";

/**
 * Central API route map. Each module keeps its routes in `config/api/modules/<module>.routes.ts`
 * and is added here with one import line and one key.
 */
export const ApiRoutes = {
    health: { prefix: "/health" },
    /** Shared realtime stream (SSE) of every module: see components/providers/realtime-provider.tsx. */
    realtime: { stream: "/realtime/stream" },
    auth: {
        login: "/auth/email/login",
        register: "/auth/email/register",
        forgot_password: "/auth/forgot-password",
        reset_password: "/auth/reset-password",
        me: "/auth/me",
        password: "/auth/me/password",
        photo: "/auth/me/photo",
        deletion: "/auth/me/deletion",
        appearance: "/auth/me/appearance",
        preferences: "/auth/me/preferences",
        logout: "/auth/logout",
        sessions: "/auth/sessions",
        session: (id: string) => `/auth/sessions/${id}`,
        switch_organization: (id: string) => `/auth/switch-organization/${id}`,
        organizations: "/auth/organizations",
        invitation: (token: string) => `/auth/invitations/${token}`,
        accept_invitation: "/auth/invitations/accept",
        /** 01 §69 — single sign-on: email → provider (start URL), then the single-use token → session. */
        sso: { discover: "/auth/sso/discover", exchange: "/auth/sso/exchange" },
        mfa: {
            status: "/auth/mfa",
            verify: "/auth/mfa/verify",
            totp_setup: "/auth/mfa/totp/setup",
            totp_confirm: "/auth/mfa/totp/confirm",
            recovery_codes: "/auth/mfa/recovery-codes",
            disable: "/auth/mfa/disable",
        },
    },
    /** MCP OAuth consent screen (/oauth/authorize): self-service for the signed-in user, no organization yet. */
    mcpOAuth: {
        request: (id: string) => `/mcp-oauth/requests/${id}`,
        approve: (id: string) => `/mcp-oauth/requests/${id}/approve`,
        deny: (id: string) => `/mcp-oauth/requests/${id}/deny`,
    },
    /** Global search (app bar): every app the caller can open, grouped per app. */
    search: { find: "/search", scopes: "/search/scopes" },
    admin: AdminApiRoutes,
    projects: ProjectsApiRoutes,
    tasks: TasksApiRoutes,
    contracts: ContractsApiRoutes,
    time: TimeApiRoutes,
    people: PeopleApiRoutes,
    messaging: MessagingApiRoutes,
    proposals: ProposalsApiRoutes,
    communications: CommunicationsApiRoutes,
    crm: CrmApiRoutes,
    automation: AutomationApiRoutes,
    docs: DocsApiRoutes,
    boards: BoardsApiRoutes,
    files: FilesApiRoutes,
    notifications: NotificationsApiRoutes,
    calendar: CalendarApiRoutes,
    billing: BillingApiRoutes,
    expenses: ExpensesApiRoutes,
    support: SupportApiRoutes,
    portal: PortalApiRoutes,
    guide: GuideApiRoutes,
    apiReference: ApiReferenceApiRoutes,
    assistant: AssistantApiRoutes,
    trash: TrashApiRoutes,
};
