import { fromMarkdown } from "mdast-util-from-markdown";

/**
 * The Markdown subset of push bodies (SPEC-0004 §5) as email HTML and plain text. Only the
 * allowed nodes are rendered; everything else is dropped. Text is always escaped.
 */

interface Node {
  type: string;
  value?: string;
  depth?: number;
  url?: string;
  ordered?: boolean;
  children?: Node[];
}

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const safeUrl = (url = "") => (/^(https:\/\/|mailto:)/i.test(url) ? url : null);

const STYLE = {
  p: "margin:0 0 16px;font-size:15px;line-height:1.7;color:#1f2937",
  h2: "margin:24px 0 12px;font-size:19px;line-height:1.4;font-weight:700;color:#0f403b",
  h3: "margin:20px 0 10px;font-size:16px;line-height:1.4;font-weight:700;color:#0f403b",
  list: "margin:0 0 16px;padding-inline-start:22px;font-size:15px;line-height:1.7;color:#1f2937",
  li: "margin:0 0 6px",
  quote: "margin:0 0 16px;padding:4px 0 4px 14px;border-left:4px solid #e3f2ef;color:#4b5563",
  a: "color:#18605a;text-decoration:underline",
};

function html(node: Node): string {
  const inner = () => (node.children ?? []).map(html).join("");
  switch (node.type) {
    case "root":
      return inner();
    case "text":
      return escape(node.value ?? "");
    case "break":
      return "<br>";
    case "paragraph":
      return `<p style="${STYLE.p}">${inner()}</p>`;
    case "heading":
      return node.depth === 2
        ? `<h2 style="${STYLE.h2}">${inner()}</h2>`
        : `<h3 style="${STYLE.h3}">${inner()}</h3>`;
    case "strong":
      return `<strong>${inner()}</strong>`;
    case "emphasis":
      return `<em>${inner()}</em>`;
    case "link": {
      const url = safeUrl(node.url);
      return url ? `<a href="${escape(url)}" style="${STYLE.a}" rel="noopener">${inner()}</a>` : inner();
    }
    case "list":
      return node.ordered
        ? `<ol style="${STYLE.list}">${inner()}</ol>`
        : `<ul style="${STYLE.list}">${inner()}</ul>`;
    case "listItem":
      // Paragraphs inside list items would add margins: render their content directly.
      return `<li style="${STYLE.li}">${(node.children ?? []).map((c) => (c.type === "paragraph" ? (c.children ?? []).map(html).join("") : html(c))).join("")}</li>`;
    case "blockquote":
      return `<blockquote style="${STYLE.quote}">${inner()}</blockquote>`;
    default:
      return "";
  }
}

function text(node: Node, depth = 0): string {
  const inner = (sep = "") => (node.children ?? []).map((c) => text(c, depth)).join(sep);
  switch (node.type) {
    case "root":
      return (node.children ?? []).map((c) => text(c, depth)).join("\n\n");
    case "text":
      return node.value ?? "";
    case "break":
      return "\n";
    case "link": {
      const url = safeUrl(node.url);
      const label = inner();
      return url && label !== url ? `${label} (${url.replace(/^mailto:/i, "")})` : label;
    }
    case "list":
      return (node.children ?? [])
        .map((c, i) => `${node.ordered ? `${i + 1}.` : "-"} ${text(c, depth + 1)}`)
        .join("\n");
    case "listItem":
      return inner("\n");
    case "blockquote":
      return inner("\n").replace(/^/gm, "> ");
    default:
      return inner();
  }
}

export function markdownToEmail(markdown: string): { html: string; text: string } {
  const tree = fromMarkdown(markdown) as Node;
  return { html: html(tree), text: text(tree).trim() };
}
