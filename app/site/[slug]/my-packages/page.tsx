import CustomerPackagesPanel from "@/components/site/shared/CustomerPackagesPanel";

export default async function StoreMyPackagesPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-10 px-4 md:px-8">
      <div className="max-w-5xl mx-auto">
        <CustomerPackagesPanel slug={slug} />
      </div>
    </div>
  );
}
