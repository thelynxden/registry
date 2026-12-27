import { describe, Package, type Query } from "../../../../components/Package.tsx";

type Props = { params: Promise<{ name: string; version: string }>; searchParams: Promise<Query> };
export async function generateMetadata({ params }: Props) {
  const { name, version } = await params;
  return describe(name, version);
}
export default async function Page({ params, searchParams }: Props) {
  const { name, version } = await params;
  return <Package name={name} version={version} query={await searchParams} />;
}
