import { useEffect, useState } from "react";

/**
 * The value, `delay` ms after it stopped changing. Use it between a search input and the query it feeds, so typing
 * "acme" sends one request instead of four:
 *
 *   const [search, setSearch] = useState("");
 *   const q = useDebouncedValue(search);
 *   const list = useCompanies({ search: q || undefined });
 */
export function useDebouncedValue<T>(value: T, delay = 300): T {
    const [debounced, setDebounced] = useState(value);
    useEffect(() => {
        const t = setTimeout(() => setDebounced(value), delay);
        return () => clearTimeout(t);
    }, [value, delay]);
    return debounced;
}
