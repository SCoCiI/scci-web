import Markdown from "react-markdown";

/**
 * Event body: the Markdown subset rendered with an allow-list (SPEC-0004 §5, ADR-0002 §9).
 * Raw HTML is never rendered; links other than https and mailto are dropped.
 */
const ALLOWED = ["p", "br", "h2", "h3", "strong", "em", "a", "ul", "ol", "li", "blockquote"];

const safeUrl = (url: string) => (/^(https:\/\/|mailto:)/i.test(url) ? url : "");

export function EventBody({ markdown }: { markdown: string }) {
  if (!markdown.trim()) return null;
  return (
    <div className="prose-scci prose-event">
      <Markdown
        allowedElements={ALLOWED}
        unwrapDisallowed
        skipHtml
        urlTransform={safeUrl}
        components={{
          a: ({ href, children }) =>
            href ? (
              <a href={href} target="_blank" rel="noopener noreferrer nofollow">
                {children}
              </a>
            ) : (
              <>{children}</>
            ),
        }}
      >
        {markdown}
      </Markdown>
    </div>
  );
}
