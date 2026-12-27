import { describe, Package, type Query } from "../../../components/Package.tsx";

type Props = { params: Promise<{ name: string }>; searchParams: Promise<Query> };
export const generateMetadata = async ({ params }: Props) => describe((await params).name);
export default async function Page({ params, searchParams }: Props) { return <Package name={(await params).name} query={await searchParams} />; }
