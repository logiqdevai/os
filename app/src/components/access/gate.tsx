import type { ReactNode } from "react";
import { RequirePermission } from "@/components/access/can";

export const gate = (anyOf: string[], element: ReactNode) => <RequirePermission anyOf={anyOf}>{element}</RequirePermission>;
