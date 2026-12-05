import CounterpartySignClient from "./CounterpartySignClient";

export default async function CounterpartySignPage({
  params,
}: {
  params: Promise<{ slug: string; token: string }>;
}) {
  const { slug, token } = await params;
  return <CounterpartySignClient slug={slug} token={token} />;
}
