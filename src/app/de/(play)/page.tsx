import type { Metadata, ResolvingMetadata } from "next";
import { HomePage, homeMetadata, type HomeSearch } from "@/features/home/home-page";

export const dynamic = "force-dynamic";

interface Props { searchParams: Promise<HomeSearch>; }

export async function generateMetadata(_props: Props, parent: ResolvingMetadata): Promise<Metadata> {
  return homeMetadata("de", (await parent).openGraph);
}

export default async function Page({ searchParams }: Props) {
  return <HomePage locale="de" search={await searchParams} />;
}
