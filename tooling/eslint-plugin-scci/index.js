// Project-specific ESLint rules (SPEC-0001 §3).

// Tailwind utilities with a physical direction. Use logical equivalents instead (ADR-0003 §7):
// ml-/mr- → ms-/me-, pl-/pr- → ps-/pe-, left-/right- → start-/end-, text-left/right → text-start/end, …
const PHYSICAL =
  /^(?:m[lr]|p[lr]|left|right|border-[lr]|rounded-(?:[lr]|tl|tr|bl|br)|scroll-[mp][lr])(?:-|$)|^(?:text|float|clear)-(?:left|right)$/;

function physicalClasses(value) {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => token.slice(token.lastIndexOf(":") + 1).replace(/^!?-?/, ""))
    .filter((utility) => PHYSICAL.test(utility));
}

const CLASS_HELPERS = new Set(["cn", "clsx", "twMerge", "cva"]);

/** @type {import("eslint").Rule.RuleModule} */
const noPhysicalDirection = {
  meta: {
    type: "problem",
    docs: { description: "Disallow physical-direction Tailwind classes; use logical (RTL-safe) ones." },
    messages: { physical: 'Use a logical class instead of "{{cls}}" (RTL support, ADR-0003 §7).' },
    schema: [],
  },
  create(context) {
    function check(node, text) {
      for (const cls of physicalClasses(text)) context.report({ node, messageId: "physical", data: { cls } });
    }
    function inClassContext(node) {
      for (let n = node.parent; n; n = n.parent) {
        if (n.type === "JSXAttribute") return n.name.name === "className";
        if (n.type === "CallExpression" && n.callee.type === "Identifier" && CLASS_HELPERS.has(n.callee.name))
          return true;
        if (n.type === "Program") return false;
      }
      return false;
    }
    return {
      Literal(node) {
        if (typeof node.value === "string" && inClassContext(node)) check(node, node.value);
      },
      TemplateElement(node) {
        if (inClassContext(node)) check(node, node.value.cooked ?? "");
      },
    };
  },
};

export default {
  meta: { name: "eslint-plugin-scci" },
  rules: { "no-physical-direction": noPhysicalDirection },
};
