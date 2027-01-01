import { Suspense, type ReactElement } from "react";
import ErrorBoundary from "@/components/ui/error-boundary";
import { PageSkeleton } from "@/components/ui/states";

export const page = (el: ReactElement) => (
    <ErrorBoundary>
        <Suspense fallback={<PageSkeleton />}>{el}</Suspense>
    </ErrorBoundary>
);
