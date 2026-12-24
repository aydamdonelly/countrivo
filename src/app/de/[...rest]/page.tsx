import { notFound } from "next/navigation";

/** Every unknown address under /de gets the German 404 instead of the English one. */
export default function UnknownGermanAddress(): never {
  notFound();
}
