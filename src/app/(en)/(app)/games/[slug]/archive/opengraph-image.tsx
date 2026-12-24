// The archive of a game shares the game's own card. The game page moved into the (play) group, so the card
// is no longer a parent segment of this page and has to be named here: same picture, same prerendering.
export { default, alt, size, contentType, generateStaticParams } from "@/app/(en)/(play)/games/[slug]/opengraph-image";
