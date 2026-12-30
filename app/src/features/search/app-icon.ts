import { Search } from "lucide-react";
import { APPS } from "@/config/apps";
import type { ModuleKey } from "@/config/apps/app.types";

/** Icon of the app that owns a module (search results are grouped per app). */
export const appIconFor = (module: ModuleKey) => APPS.find((a) => a.module === module)?.icon ?? Search;
