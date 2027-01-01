import { AdminRoutes } from "./modules/admin.routes";
import { ApiReferenceRoutes } from "./modules/api-reference.routes";
import { AuthRoutes } from "./modules/auth.routes";
import { AutomationRoutes } from "./modules/automation.routes";
import { BillingRoutes } from "./modules/billing.routes";
import { BoardsRoutes } from "./modules/boards.routes";
import { CalendarRoutes } from "./modules/calendar.routes";
import { CampaignsRoutes } from "./modules/campaigns.routes";
import { ClientPortalRoutes } from "./modules/client-portal.routes";
import { ContractsRoutes } from "./modules/contracts.routes";
import { CrmRoutes } from "./modules/crm.routes";
import { DocsRoutes } from "./modules/docs.routes";
import { ExpensesRoutes } from "./modules/expenses.routes";
import { FilesRoutes } from "./modules/files.routes";
import { GuideRoutes } from "./modules/guide.routes";
import { HomeRoutes } from "./modules/home.routes";
import { MessagesRoutes } from "./modules/messages.routes";
import { NotificationsRoutes } from "./modules/notifications.routes";
import { PeopleRoutes } from "./modules/people.routes";
import { PortalRoutes } from "./modules/portal.routes";
import { ProjectsRoutes } from "./modules/projects.routes";
import { ProposalsRoutes } from "./modules/proposals.routes";
import { SearchRoutes } from "./modules/search.routes";
import { SettingsRoutes } from "./modules/settings.routes";
import { SupportRoutes } from "./modules/support.routes";
import { TasksRoutes } from "./modules/tasks.routes";
import { TimeRoutes } from "./modules/time.routes";

/**
 * Every page address of the app. Components link through this object and never write a path as a string.
 * Each section keeps its addresses in `routes/modules/<section>.routes.ts`.
 */
export const Routes = {
    admin: AdminRoutes,
    apiReference: ApiReferenceRoutes,
    auth: AuthRoutes,
    automation: AutomationRoutes,
    billing: BillingRoutes,
    boards: BoardsRoutes,
    calendar: CalendarRoutes,
    campaigns: CampaignsRoutes,
    clientPortal: ClientPortalRoutes,
    contracts: ContractsRoutes,
    crm: CrmRoutes,
    docs: DocsRoutes,
    expenses: ExpensesRoutes,
    files: FilesRoutes,
    guide: GuideRoutes,
    home: HomeRoutes,
    messages: MessagesRoutes,
    notifications: NotificationsRoutes,
    people: PeopleRoutes,
    portal: PortalRoutes,
    projects: ProjectsRoutes,
    proposals: ProposalsRoutes,
    search: SearchRoutes,
    settings: SettingsRoutes,
    support: SupportRoutes,
    tasks: TasksRoutes,
    time: TimeRoutes,
} as const;
