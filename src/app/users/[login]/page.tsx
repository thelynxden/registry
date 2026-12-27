import { describeAccount, Profile } from "../../../components/Profile.tsx";

type Props = { params: Promise<{ login: string }> };
export const generateMetadata = async ({ params }: Props) => describeAccount("person", (await params).login);
export default async function Page({ params }: Props) { return <Profile kind="person" login={(await params).login} />; }
