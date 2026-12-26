import * as React from "react";
import * as AvatarPrimitive from "@radix-ui/react-avatar";

import { cn } from "@/lib/utils";

/** The `src` of the AvatarImage among the children (null when there is none). */
const imageSrcOf = (children: React.ReactNode): string | null => {
    let src: string | null = null;
    React.Children.forEach(children, (child) => {
        if (React.isValidElement<{ src?: string }>(child) && child.type === AvatarImage) src = child.props.src ?? null;
    });
    return src;
};

/**
 * Radix keeps the image's "loaded" state on the root after the image is removed (e.g. the profile photo is deleted), so the
 * fallback initials stayed hidden until a reload. Keying the root by the image source starts it fresh whenever the image
 * changes or goes away.
 */
const Avatar = React.forwardRef<React.ElementRef<typeof AvatarPrimitive.Root>, React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Root>>(({ className, children, ...props }, ref) => (
    <AvatarPrimitive.Root key={imageSrcOf(children) ?? "none"} ref={ref} className={cn("relative flex h-10 w-10 shrink-0 overflow-hidden rounded-full", className)} {...props}>
        {children}
    </AvatarPrimitive.Root>
));
Avatar.displayName = AvatarPrimitive.Root.displayName;

const AvatarImage = React.forwardRef<React.ElementRef<typeof AvatarPrimitive.Image>, React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Image>>(({ className, ...props }, ref) => <AvatarPrimitive.Image ref={ref} className={cn("aspect-square h-full w-full", className)} {...props} />);
AvatarImage.displayName = AvatarPrimitive.Image.displayName;

const AvatarFallback = React.forwardRef<React.ElementRef<typeof AvatarPrimitive.Fallback>, React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Fallback>>(({ className, ...props }, ref) => <AvatarPrimitive.Fallback ref={ref} className={cn("flex h-full w-full items-center justify-center rounded-full bg-muted", className)} {...props} />);
AvatarFallback.displayName = AvatarPrimitive.Fallback.displayName;

export { Avatar, AvatarImage, AvatarFallback };
