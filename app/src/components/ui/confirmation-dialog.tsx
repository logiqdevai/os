import { useEffect, useId, useState, type ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertTriangle } from "lucide-react";

interface ConfirmationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "destructive" | "default";
  icon?: React.ReactNode;
  isLoading?: boolean;
  /** Extra content under the description (e.g. what will be deleted, blockers). */
  children?: ReactNode;
  /**
   * Typed confirmation for permanent actions: the confirm button stays disabled until this exact text is typed
   * (case-insensitive, surrounding spaces ignored).
   */
  confirmPhrase?: string;
  /** Disables the confirm button (e.g. while the impact preview loads or when the action is blocked). */
  confirmDisabled?: boolean;
}

const ConfirmationDialog = ({ isOpen, onClose, onConfirm, title, description, confirmText = "Confirm", cancelText = "Cancel", variant = "default", icon, isLoading = false, children, confirmPhrase, confirmDisabled = false }: ConfirmationDialogProps) => {
  const inputId = useId();
  const [typed, setTyped] = useState("");
  // A fresh dialog always starts empty, so the phrase is typed again for every confirmation.
  useEffect(() => {
    if (!isOpen) setTyped("");
  }, [isOpen]);
  const phraseOk = !confirmPhrase || typed.trim().toLowerCase() === confirmPhrase.trim().toLowerCase();
  const canConfirm = phraseOk && !confirmDisabled && !isLoading;

  const handleConfirm = () => {
    if (canConfirm) onConfirm();
  };

  const handleCancel = () => {
    onClose();
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isLoading) {
          handleCancel();
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${variant === "destructive" ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}>{icon || <AlertTriangle className="h-5 w-5" />}</div>
            <div>
              <DialogTitle className="text-left">{title}</DialogTitle>
              <DialogDescription className="text-left mt-1">{description}</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        {children}
        {confirmPhrase && (
          <form
            className="space-y-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              handleConfirm();
            }}
          >
            <Label htmlFor={inputId} className="text-[13px] font-normal text-muted-foreground">
              Type <span className="font-medium text-foreground">{confirmPhrase}</span> to confirm
            </Label>
            <Input id={inputId} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} disabled={isLoading || confirmDisabled} />
          </form>
        )}
        <DialogFooter className="flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2">
          <Button variant="outline" onClick={handleCancel} disabled={isLoading}>
            {cancelText}
          </Button>
          <Button variant={variant} onClick={handleConfirm} disabled={!canConfirm} className="gap-2">
            {isLoading && <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
            {confirmText}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default ConfirmationDialog;
