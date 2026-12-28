import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import AuthLayout from "@/pages/auth/layout";
import SignInPage from "@/pages/auth/pages/sign-in";
import SignUpPage from "@/pages/auth/pages/sign-up";
import ForgotPasswordPage from "@/pages/auth/pages/forgot-password";
import ResetPasswordPage from "@/pages/auth/pages/reset-password";
import InvitePage from "@/pages/auth/pages/invite";
import AppShell from "@/components/layout/app-shell";
import { PageSkeleton } from "@/components/ui/states";
import ErrorBoundary from "@/components/ui/error-boundary";
import { MODULE_ROUTES } from "./module-routes";
import { PUBLIC_ROUTES } from "./public-routes";

/** 01 §74 — forced MFA enrolment, outside the shell (signed in, but the rest of the app is blocked). */
const MfaSetupPage = lazy(() => import("@/pages/settings/pages/mfa-setup"));
/** 01 §75 — MCP OAuth consent, outside the shell (signed in; the MCP client waits for the redirect). */
const McpAuthorizePage = lazy(() => import("@/pages/settings/pages/mcp-authorize"));

export default function AppRoutes() {
    return (
        <Routes>
            <Route path="/auth" element={<AuthLayout />}>
                <Route path="sign-in" element={<SignInPage />} />
                <Route path="sign-up" element={<SignUpPage />} />
                <Route path="forgot-password" element={<ForgotPasswordPage />} />
                <Route path="reset-password" element={<ResetPasswordPage />} />
                <Route path="invite/:token" element={<InvitePage />} />
                <Route index element={<Navigate to="/auth/sign-in" replace />} />
            </Route>

            {PUBLIC_ROUTES.map(({ path, Component }) => (
                <Route
                    key={path}
                    path={path}
                    element={
                        <ErrorBoundary>
                            <Suspense fallback={<PageSkeleton />}>
                                <Component />
                            </Suspense>
                        </ErrorBoundary>
                    }
                />
            ))}

            <Route
                path="/mfa-setup"
                element={
                    <ErrorBoundary>
                        <Suspense fallback={<PageSkeleton />}>
                            <MfaSetupPage />
                        </Suspense>
                    </ErrorBoundary>
                }
            />

            <Route
                path="/oauth/authorize"
                element={
                    <ErrorBoundary>
                        <Suspense fallback={<PageSkeleton />}>
                            <McpAuthorizePage />
                        </Suspense>
                    </ErrorBoundary>
                }
            />

            <Route element={<AppShell />}>
                {MODULE_ROUTES.map(({ path, Component, Fallback = PageSkeleton }) => (
                    <Route
                        key={path}
                        path={path}
                        element={
                            <ErrorBoundary>
                                <Suspense fallback={<Fallback />}>
                                    <Component />
                                </Suspense>
                            </ErrorBoundary>
                        }
                    />
                ))}
                <Route index element={<Navigate to="/home" replace />} />
                <Route path="*" element={<Navigate to="/home" replace />} />
            </Route>
        </Routes>
    );
}
