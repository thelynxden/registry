import type { Metadata } from "next";
import { Package } from "../../../components/Package.tsx";

type Props = { params: Promise<{ name: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { name } = await params;
  return { title: name, description: `The Lynx package ${name}: how to add it, its versions and what it depends on.`, alternates: { canonical: `/packages/${name}` } };
}
export default async function Page({ params }: Props) { return <Package name={(await params).name} />; }
