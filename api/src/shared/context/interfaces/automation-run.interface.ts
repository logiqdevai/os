// -------------------------------------------------------------------------------------------------
// Loop protection: actions run inside this async context, so events they publish (EventsService emits the
// bus event in the same async chain) can be linked back to the run that caused them (20 §6).
// -------------------------------------------------------------------------------------------------
export interface AutomationRunContext {
    run_id: string;
    rule_id: string;
    trigger_depth: number;
}
