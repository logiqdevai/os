/** Addresses of sign-in and account access. */
export const AuthRoutes = {
    signIn: "/auth/sign-in",
    signUp: "/auth/sign-up",
    forgotPassword: "/auth/forgot-password",
    inviteRoot: "/auth/invite",
    invite: (token: string) => `/auth/invite/${token}`,
} as const;
