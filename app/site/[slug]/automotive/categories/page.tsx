import Link from "next/link";
import { notFound } from "next/navigation";
import { findCompanyCached } from "@/lib/company-fetcher";
import { getVehicleFacets } from "@/lib/automotive/publicVehicles";
import { CARD, listingsUrl, PAGE, PRIMARY, WIDTH } from "@/components/site/automotive/ui";

export const dynamic = "force-dynamic";

/** The kinds and makes of vehicle on show, with how many there are of each. */
export default async function BrowsePage({ params }: { params: Promise<{ slug: string }> }) {
  const company = await findCompanyCached((await params).slug, "lean");
  if (!company) notFound();
  const { bodyTypes, makes, total } = await getVehicleFacets(company.id);
  const group = (title: string, key: string, rows: { name: string; count: number }[]) => rows.length > 0 && (
    <section className="mt-10">
      <h2 className="mb-4 text-xl font-bold">{title}</h2>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {rows.map((r) => <li key={r.name}><Link href={listingsUrl({ [key]: r.name })} className={`${CARD} block p-5 transition hover:border-[color:var(--accent)] hover:shadow-lg`}><span className="block font-bold">{r.name}</span><span className="text-sm text-slate-600 dark:text-slate-400">{r.count} {r.count === 1 ? "vehicle" : "vehicles"}</span></Link></li>)}
      </ul>
    </section>
  );
  return (
    <div className={PAGE}>
      <div className={`${WIDTH} py-10`}>
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Browse vehicles</h1>
        {total === 0 && <p className="mt-6 text-slate-600 dark:text-slate-400">No vehicles are listed yet.</p>}
        {group("By type", "vehicleType", bodyTypes)}
        {group("By make", "make", makes)}
        <Link href={listingsUrl()} className={`${PRIMARY} mt-10`}>See all vehicles</Link>
      </div>
    </div>
  );
}
