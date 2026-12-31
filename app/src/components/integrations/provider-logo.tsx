import { Mail } from "lucide-react";
import type { IntegrationProvider } from "@/features/admin/integrations/interfaces/integrations.interfaces";
import { cn } from "@/lib/utils";
import openai from "@/assets/integrations/openai.svg";
import anthropic from "@/assets/integrations/anthropic.svg";
import typesafe from "@/assets/integrations/typesafe.svg";
import resend from "@/assets/integrations/resend.svg";
import sendgrid from "@/assets/integrations/sendgrid.svg";
import twilio from "@/assets/integrations/twilio.svg";
import stripe from "@/assets/integrations/stripe.svg";
import vivaWallet from "@/assets/integrations/viva-wallet.svg";
import figma from "@/assets/integrations/figma.svg";

/**
 * Official provider marks (src/assets/integrations). Sources: Iconify "logos" set (gilbarbara/logos, CC0) for most;
 * Stripe is its app icon (white S on Stripe purple, path from Simple Icons, CC0); Viva Wallet from Iconify "thesvg-color".
 * `mono` marks are black by brand: they are drawn through a CSS mask in the foreground color, so they read in both themes.
 */
const LOGOS: Record<Exclude<IntegrationProvider, "SMTP">, { src: string; mono?: boolean }> = {
    OPENAI: { src: openai, mono: true },
    ANTHROPIC: { src: anthropic, mono: true },
    TYPESAFE: { src: typesafe, mono: true },
    RESEND: { src: resend, mono: true },
    SENDGRID: { src: sendgrid },
    TWILIO: { src: twilio },
    STRIPE: { src: stripe },
    VIVA_WALLET: { src: vivaWallet, mono: true },
    FIGMA: { src: figma },
};

const SIZES = { sm: { tile: "size-7 rounded-md", mark: "size-4" }, md: { tile: "size-9 rounded-lg", mark: "size-5" }, lg: { tile: "size-11 rounded-xl", mark: "size-6" } };

interface ProviderLogoProps {
    provider: IntegrationProvider;
    size?: keyof typeof SIZES;
    className?: string;
}

/** A provider's official logo on a neutral tile. SMTP (no brand) shows a mail icon. */
export function ProviderLogo({ provider, size = "md", className }: ProviderLogoProps) {
    const s = SIZES[size];
    const logo = provider === "SMTP" ? null : LOGOS[provider];
    return (
        <span className={cn("grid flex-none place-items-center border border-border bg-background", s.tile, className)} aria-hidden>
            {!logo ? (
                <Mail className={cn(s.mark, "text-muted-foreground")} />
            ) : logo.mono ? (
                <span className={cn(s.mark, "bg-foreground")} style={{ mask: `url("${logo.src}") center / contain no-repeat`, WebkitMask: `url("${logo.src}") center / contain no-repeat` }} />
            ) : (
                <img src={logo.src} alt="" className={cn(s.mark, "object-contain")} draggable={false} />
            )}
        </span>
    );
}
