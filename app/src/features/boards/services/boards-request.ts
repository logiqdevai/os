/** Every call goes through axios; a failure becomes a readable Error (the API's message when there is one). */
export async function boardsRequest<T>(run: () => Promise<{ data: T }>, fallback: string): Promise<T> {
    try {
        return (await run()).data;
    } catch (error) {
        const e = error as { response?: { status?: number; data?: { message?: string; code?: string } } };
        const err = new Error(e.response?.data?.message ?? fallback) as Error & { status?: number; code?: string; data?: unknown };
        err.status = e.response?.status;
        err.code = e.response?.data?.code;
        err.data = e.response?.data;
        throw err;
    }
}
