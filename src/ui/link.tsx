"use client";

import NextLink from "next/link";
import { useState, type ComponentProps } from "react";
import { useLocale } from "@/i18n/context";
import { leavesLanguage, localePath } from "@/i18n/locale";

type LinkProps = ComponentProps<typeof NextLink>;

/**
 * Every link inside the site. It writes the address of the page's own language, so a component says
 * `/games/pinpoint` once and works on both sides. A page that exists in English only opens as a new
 * document, because each language has its own `<html>`. Nothing is fetched ahead for a link that merely stands on the page:
 * a link that should be warm says so, the others wait until a pointer, a finger or the keyboard reaches for them.
 */
export function Link({ href, prefetch, replace, scroll, onNavigate, transitionTypes, ...props }: LinkProps) {
  const locale = useLocale();
  // Reached for by a pointer, a finger or the keyboard: from then on Next may fetch what the page behind it shares.
  const [reached, setReached] = useState(false);
  const ahead = prefetch ?? (reached ? null : false);
  const reach = {
    onPointerEnter: (event: Parameters<NonNullable<LinkProps["onPointerEnter"]>>[0]) => { props.onPointerEnter?.(event); setReached(true); },
    onPointerDown: (event: Parameters<NonNullable<LinkProps["onPointerDown"]>>[0]) => { props.onPointerDown?.(event); setReached(true); },
    onFocus: (event: Parameters<NonNullable<LinkProps["onFocus"]>>[0]) => { props.onFocus?.(event); setReached(true); },
  };
  if (typeof href !== "string") return <NextLink href={href} prefetch={ahead} replace={replace} scroll={scroll} onNavigate={onNavigate} transitionTypes={transitionTypes} {...props} {...reach} />;
  const target = localePath(locale, href);
  if (leavesLanguage(locale, target)) return <a href={target} hrefLang="en" {...props} />;
  return <NextLink href={target} prefetch={ahead} replace={replace} scroll={scroll} onNavigate={onNavigate} transitionTypes={transitionTypes} {...props} {...reach} />;
}
