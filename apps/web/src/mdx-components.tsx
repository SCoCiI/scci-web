import type { MDXComponents } from "mdx/types";

// Required by @next/mdx for the App Router. Styling is applied by the `.prose-scci` wrapper.
export function useMDXComponents(components: MDXComponents): MDXComponents {
  return {
    a: ({ href = "", ...props }) =>
      /^https?:\/\//.test(href) ? (
        <a href={href} target="_blank" rel="noopener noreferrer" {...props} />
      ) : (
        <a href={href} {...props} />
      ),
    ...components,
  };
}
