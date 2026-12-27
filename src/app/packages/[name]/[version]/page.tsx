import type { Metadata } from "next";
import { Package } from "../../../../components/Package.tsx";

type Props = { params: Promise<{ name: string; version: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { name, version } = await params;
  return { title: `${name} ${version}`, alternates: { canonical: `/packages/${name}` } };
}
export default async function Page({ params }: Props) {
  const { name, version } = await params;
  return <Package name={name} version={version} />;
}
