import { fromMarkdown } from "mdast-util-from-markdown";

/**
 * The Markdown subset allowed in event bodies (SPEC-0004 §5, ADR-0002 §9). The editor only
 * produces these nodes, but the API checks again so a crafted request cannot store anything else.
 */

const ALLOWED = new Set([
  "root",
  "paragraph",
  "text",
  "break",
  "heading",
  "strong",
  "emphasis",
  "link",
  "list",
  "listItem",
  "blockquote",
]);

export const ALLOWED_LINK = /^(https:\/\/|mailto:)/i;

interface Node {
  type: string;
  depth?: number;
  url?: string;
  children?: Node[];
  position?: { start: { line: number } };
}

export interface BodyProblem {
  line: number;
  reason: "node" | "heading" | "link";
  node: string;
}

/** Returns the first construct outside the subset, or null when the body is acceptable. */
export function checkBody(markdown: string): BodyProblem | null {
  const tree = fromMarkdown(markdown) as Node;
  const walk = (node: Node): BodyProblem | null => {
    const line = node.position?.start.line ?? 1;
    if (!ALLOWED.has(node.type)) return { line, reason: "node", node: node.type };
    if (node.type === "heading" && node.depth !== 2 && node.depth !== 3) {
      return { line, reason: "heading", node: `h${node.depth}` };
    }
    if (node.type === "link" && !ALLOWED_LINK.test(node.url ?? "")) {
      return { line, reason: "link", node: node.url ?? "" };
    }
    for (const child of node.children ?? []) {
      const problem = walk(child);
      if (problem) return problem;
    }
    return null;
  };
  return walk(tree);
}
