import type { ReactNode } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

const absolute = (url?: string) => !!url && /^https:\/\//i.test(url);
const slug = (text: string) => "readme-" + text.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, "").trim().replace(/\s+/g, "-");
const plain = (node: ReactNode): string => Array.isArray(node) ? node.map(plain).join("") : typeof node === "string" || typeof node === "number" ? String(node) : node && typeof node === "object" && "props" in node ? plain((node.props as { children?: ReactNode }).children) : "";

/** The `##` headings, for a table of contents. */
export function outlineOf(markdown: string): { id: string; text: string }[] {
  let code = false;
  const found = new Map<string, string>();
  for (const line of markdown.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) code = !code;
    const text = !code && /^##\s+(.+?)\s*#*$/.exec(line)?.[1]?.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[`*_]/g, "");
    if (text && !found.has(slug(text))) found.set(slug(text), text);
  }
  return [...found].map(([id, text]) => ({ id, text }));
}

/** Text from strangers: react-markdown leaves out HTML and unsafe addresses, and this leaves out what cannot work here. */
export function Readme({ text }: { text: string }) {
  return (
    <div className="prose">
      <Markdown remarkPlugins={[remarkGfm]} components={{
        h2: ({ children }) => <h2 id={slug(plain(children))}>{children}</h2>,
        h3: ({ children }) => <h3 id={slug(plain(children))}>{children}</h3>,
        a: ({ href, children }) => absolute(href) ? <a href={href} rel="nofollow ugc noopener noreferrer">{children}</a> : href?.startsWith("#") ? <a href={`#readme-${href.slice(1).replace(/^user-content-/, "")}`}>{children}</a> : <>{children}</>,
        img: ({ src, alt }) => typeof src === "string" && absolute(src) ? <img src={src} alt={alt ?? ""} loading="lazy" referrerPolicy="no-referrer" /> : <>{alt}</>,
      }}>{text}</Markdown>
    </div>
  );
}
