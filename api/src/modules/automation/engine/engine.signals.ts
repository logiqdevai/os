import { AutomationRunStatus } from 'generated/prisma';
import { ActionError } from './engine.errors';

/** A block paused the run (wait, approval, event). */
export class Suspend {
    constructor(readonly status: AutomationRunStatus, readonly until: Date | null) { }
}

/** A Stop block ended the run. */
export class StopRun {
    constructor(readonly status: 'succeeded' | 'failed', readonly message: string | null, readonly nodeId: string) { }
}

/** A block failed with on_error "stop". */
export class NodeFailure {
    constructor(readonly nodeId: string, readonly error: ActionError) { }
}
