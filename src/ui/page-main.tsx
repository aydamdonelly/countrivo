import type { ComponentPropsWithoutRef } from "react";

/*
 * The one main landmark of a page: what the page is about, between the header and the foot, which stand
 * beside it and never inside. The skip link of the header leads here. A page writes it once, around its
 * content, or as its outermost element with that element's own class; the foot comes after it.
 */
export function PageMain(props: ComponentPropsWithoutRef<"main">) {
  return <main id="content" {...props} />;
}
