import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSaveProjectAsTemplate } from "@/features/projects/hooks/use-projects";
import type { ProjectDetail } from "@/features/projects/interfaces/projects.interfaces";

/**
 * "Make this a template" (05 §37): copies the project's milestones, top-level tasks, checklists, deliverables and
 * workstreams into a new template, with dates as day offsets from the project start. Opens the template list afterwards.
 * @perm projects.settings.manage + projects.projects.read · @api POST /projects/:id/save-as-template · @audit project.saved_as_template, project_template.created
 */
export function SaveAsTemplateDialog({ open, onOpenChange, project }: { open: boolean; onOpenChange: (o: boolean) => void; project: ProjectDetail }) {
    const save = useSaveProjectAsTemplate();
    const navigate = useNavigate();
    const [name, setName] = useState("");
    const [key, setKey] = useState<string | null>(null);
    const current = `${open}-${project.id}`;
    if (key !== current) {
        setKey(current);
        setName(`${project.name} template`);
    }
    const counts = [`${project.summary.milestones.total} milestones`, `${project.summary.tasks.total} tasks`].join(" and ");
    return (
        <Dialog open={open} onOpenChange={(o) => !save.isPending && onOpenChange(o)}>
            <DialogContent className="sm:max-w-md">
                <form
                    className="space-y-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (!name.trim()) return;
                        save.mutate({ id: project.id, name: name.trim() }, { onSuccess: () => { onOpenChange(false); navigate("/projects/settings?tab=templates"); } });
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>Make this a template</DialogTitle>
                        <DialogDescription>
                            Copies {counts}, checklists, deliverables and workstreams. Dates become days from the project start. This project is not changed.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-1.5">
                        <Label htmlFor="save-tpl-name">Template name</Label>
                        <Input id="save-tpl-name" autoFocus value={name} maxLength={160} onChange={(e) => setName(e.target.value)} />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={save.isPending}>Cancel</Button>
                        <Button type="submit" disabled={!name.trim()} loading={save.isPending}>Create template</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
