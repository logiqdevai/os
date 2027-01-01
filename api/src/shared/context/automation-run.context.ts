import { AsyncLocalStorage } from 'async_hooks';
import { AutomationRunContext } from '@/shared/context/interfaces/automation-run.interface';

export const automationRunStorage = new AsyncLocalStorage<AutomationRunContext>();
