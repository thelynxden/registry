import { Search } from "../components/Search.tsx";

export default function NotFound() {
  return (
    <div className="max-w-[760px] pt-[clamp(40px,12vh,130px)]">
      <h1 className="display text-[clamp(2.2rem,5vw,3.6rem)]">There is nothing here.</h1>
      <p className="mt-4 mb-7 text-xl text-slate">No package or page has this address. Search for what you need.</p>
      <Search />
    </div>
  );
}
