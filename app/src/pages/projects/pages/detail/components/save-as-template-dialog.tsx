import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSaveProjectAsTemplate } from "@/features/projects/hooks/use-projects";
import type { ProjectDetail } from "@/features/projects/interfaces/projects.interfaces";
import { Routes } from "@/routes/routes";

/**
 * "Make this a template" (05 §37): copies the project's milestones, checklists, deliverables and workstreams into a new
 * template, with dates as day offsets from the project start. The project's own tasks are copied only when the person
 * turns on "Include open tasks" (off by default). Opens the template list afterwards.
 * @perm projects.settings.manage + projects.projects.read · @api POST /projects/:id/save-as-template · @audit project.saved_as_template, project_template.created
 */
export function SaveAsTemplateDialog({ open, onOpenChange, project }: { open: boolean; onOpenChange: (o: boolean) => void; project: ProjectDetail }) {
    const save = useSaveProjectAsTemplate();
    const navigate = useNavigate();
    const [name, setName] = useState("");
    const [includeTasks, setIncludeTasks] = useState(false);
    const [key, setKey] = useState<string | null>(null);
    const current = `${open}-${project.id}`;
    if (key !== current) {
        setKey(current);
        setName(`${project.name} template`);
        setIncludeTasks(false);
    }
    const openTasks = project.summary.tasks.open;
    return (
        <Dialog open={open} onOpenChange={(o) => !save.isPending && onOpenChange(o)}>
            <DialogContent className="sm:max-w-md">
                <form
                    className="space-y-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (!name.trim()) return;
                        save.mutate({ id: project.id, name: name.trim(), include_tasks: includeTasks }, { onSuccess: () => { onOpenChange(false); navigate(`${Routes.projects.settings}?tab=templates`); } });
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>Make this a template</DialogTitle>
                        <DialogDescription>
                            Copies the {project.summary.milestones.total} milestones, checklists, deliverables and workstreams. Dates become days from the project start. This project is not changed.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-1.5">
                        <Label htmlFor="save-tpl-name">Template name</Label>
                        <Input id="save-tpl-name" autoFocus value={name} maxLength={160} onChange={(e) => setName(e.target.value)} />
                    </div>
                    {openTasks > 0 && (
                        <div className="flex items-start justify-between gap-3 rounded-md border border-border p-3">
                            <div className="space-y-0.5">
                                <Label htmlFor="save-tpl-tasks">Include open tasks</Label>
                                <p className="text-xs text-muted-foreground">Add this project's {openTasks} open {openTasks === 1 ? "task" : "tasks"} as template tasks. Every new project from the template gets its own copies.</p>
                            </div>
                            <Switch id="save-tpl-tasks" checked={includeTasks} onCheckedChange={setIncludeTasks} />
                        </div>
                    )}
                    <DialogFooter>
                        <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={save.isPending}>Cancel</Button>
                        <Button type="submit" disabled={!name.trim()} loading={save.isPending}>Create template</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
