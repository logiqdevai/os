import { useState } from "react";
import { Link } from "react-router-dom";
import { Workflow } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { usePermissions } from "@/hooks/use-permission";
import { toast } from "@/hooks/use-toast";
import { useRecordWorkflows, useRunForRecord } from "@/features/automation/hooks/use-automation";
import { Routes } from "@/routes/routes";

/**
 * "Run workflow" on a record page: published, enabled manual workflows whose trigger is set to this record type (20 §12).
 * Hidden when the person lacks automation.rules.run or there is no such workflow.
 * @perm automation.rules.run · @api GET /automation/rules/for-record · POST /automation/rules/:id/run-for-record · @mcp automation_rules_run_for_record
 */
export function RunWorkflowButton({ entityType, entityId, size = "default" }: { entityType: string; entityId: string; size?: "default" | "sm" }) {
    const p = usePermissions();
    const allowed = p.can("automation.rules.run");
    const workflows = useRecordWorkflows(entityType, allowed);
    const run = useRunForRecord();
    const [running, setRunning] = useState<string | null>(null);
    if (!allowed || !workflows.data?.length) return null;

    const start = (id: string, name: string) => {
        setRunning(id);
        run.mutate(
            { id, entity_type: entityType, entity_id: entityId },
            {
                onSuccess: (r) => toast({ title: `“${name}” started`, description: <Link to={Routes.automation.run(r.id)} className="underline">View the run</Link> }),
                onSettled: () => setRunning(null),
            },
        );
    };

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="outline" size={size} loading={!!running}><Workflow /> Run workflow</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel>Workflows for this record</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {workflows.data.map((w) => (
                    <DropdownMenuItem key={w.id} disabled={!!running} onSelect={() => start(w.id, w.name)} className="flex-col items-start gap-0">
                        <span className="text-[13px]">{w.name}</span>
                        {w.description && <span className="line-clamp-2 text-xs text-muted-foreground">{w.description}</span>}
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
