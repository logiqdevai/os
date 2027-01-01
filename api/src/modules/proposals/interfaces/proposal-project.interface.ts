/** Result of creating a project from a proposal. */
export interface ProposalProjectResult {
    project_id: string;
    project_name: string;
    /** Whether the proposal now points at this project (it did not have one before). */
    linked_to_proposal: boolean;
}
