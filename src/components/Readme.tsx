import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

const absolute = (url?: string) => !!url && /^https:\/\//i.test(url);
/** Text from strangers: react-markdown leaves out HTML and unsafe addresses, and this leaves out what cannot work here. */
export function Readme({ text }: { text: string }) {
  return (
    <div className="prose">
      <Markdown remarkPlugins={[remarkGfm]} components={{
        a: ({ href, children }) => absolute(href) || href?.startsWith("#") ? <a href={href} rel="nofollow ugc noopener noreferrer">{children}</a> : <>{children}</>,
        img: ({ src, alt }) => typeof src === "string" && absolute(src) ? <img src={src} alt={alt ?? ""} loading="lazy" referrerPolicy="no-referrer" /> : <>{alt}</>,
      }}>{text}</Markdown>
    </div>
  );
}
