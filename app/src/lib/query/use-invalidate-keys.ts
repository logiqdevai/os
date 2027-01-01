import { useQueryClient, type QueryKey } from "@tanstack/react-query";

/** Returns a function that refreshes the given queries (it does not wait for them). */
export function useInvalidateKeys(...keys: QueryKey[]) {
    const qc = useQueryClient();
    return () => {
        for (const queryKey of keys) qc.invalidateQueries({ queryKey });
    };
}
