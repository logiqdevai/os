import { create } from "zustand";
import { persist } from "zustand/middleware";

/** Credentials only. Everything else about the session (user, organizations, permissions) comes from `useSession()`. */
interface AuthState {
    access_token: string | null;
    /** When the access token expires (epoch milliseconds), from the sign-in response's `expires_in` seconds. */
    expires_at: number | null;
    /** Organization chosen in the switcher; sent as `X-Organization-Id`. */
    organization_id: string | null;
    setCredentials(input: { access_token: string; expires_in: number }): void;
    setOrganization(organization_id: string | null): void;
    clear(): void;
}

const STORE_KEY = "auth";

export const useAuthStore = create<AuthState>()(
    persist(
        (set) => ({
            access_token: null,
            expires_at: null,
            organization_id: null,
            setCredentials: ({ access_token, expires_in }) => set({ access_token, expires_at: Date.now() + expires_in * 1000 }),
            setOrganization: (organization_id) => set({ organization_id }),
            clear: () => set({ access_token: null, expires_at: null, organization_id: null }),
        }),
        { name: STORE_KEY }
    )
);

export const getAuthStoreState = () => useAuthStore.getState();

export const isLoggedIn = (state: Pick<AuthState, "access_token" | "expires_at">) =>
    !!state.access_token && (!state.expires_at || state.expires_at > Date.now());
