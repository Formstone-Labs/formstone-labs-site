import type { Metadata } from "next";
import Link from "next/link";
import { Directory } from "@/components/Directory";
import { Stonework } from "@/components/Stonework";
import { studio } from "@/lib/content";

export const metadata: Metadata = { title: "Projects | Formstone Labs", description: studio.description };

/** The same information as the neighborhood, with no walking. */
export default function DirectoryPage() {
  return (
    <main className="plain">
      <Stonework />
      <div className="plain-body">
        <h1 className="script">{studio.name}</h1>
        <p className="lede">{studio.headline}</p>
        <Directory />
        <p>
          <Link href="/">Walk the neighborhood instead</Link>
        </p>
        <p className="fine">© 2026 Formstone Labs LLC</p>
      </div>
    </main>
  );
}
