"use client";

import { Markdown } from "@tiptap/markdown";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { Modal, primaryButton, secondaryButton } from "../ui";

/**
 * Rich-text editor for event bodies (PRD-0005 §5.3, SPEC-0004 §5). Only the allowed formats are
 * enabled, so pasted content is reduced to them; the value is read and written as Markdown.
 */

const extensions = [
  StarterKit.configure({
    heading: { levels: [2, 3] },
    code: false,
    codeBlock: false,
    horizontalRule: false,
    strike: false,
    underline: false,
    link: {
      openOnClick: false,
      autolink: true,
      protocols: ["mailto"],
      defaultProtocol: "https",
      isAllowedUri: (url) => /^(https:\/\/|mailto:)/i.test(url),
    },
  }),
  Markdown,
];

export function RichText({
  id,
  value,
  onChange,
  labelledBy,
  dir,
  lang,
}: {
  id: string;
  value: string;
  onChange: (markdown: string) => void;
  labelledBy: string;
  dir: "ltr" | "rtl";
  lang: string;
}) {
  const last = useRef(value);
  const editor = useEditor({
    extensions,
    content: value,
    contentType: "markdown",
    immediatelyRender: false,
    editorProps: {
      attributes: {
        id,
        role: "textbox",
        "aria-multiline": "true",
        "aria-labelledby": labelledBy,
        dir,
        lang,
        class: "prose-scci prose-event min-h-60 px-4 py-3 focus:outline-none",
      },
    },
    onUpdate: ({ editor }) => {
      const markdown = editor.getMarkdown();
      last.current = markdown;
      onChange(markdown);
    },
  });

  // Replace the content when the value changes from outside (e.g. after reloading).
  useEffect(() => {
    if (editor && value !== last.current) {
      last.current = value;
      editor.commands.setContent(value, { contentType: "markdown", emitUpdate: false });
    }
  }, [editor, value]);

  return (
    <div className="rounded-xl border border-neutral-300 bg-white focus-within:border-brand-500 focus-within:ring-1 focus-within:ring-brand-500">
      {editor && <Toolbar editor={editor} />}
      <EditorContent editor={editor} />
    </div>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  const t = useTranslations("events.editor");
  const [linkOpen, setLinkOpen] = useState(false);
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      link: e.isActive("link"),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      quote: e.isActive("blockquote"),
      undo: e.can().undo(),
      redo: e.can().redo(),
    }),
  });

  const chain = () => editor.chain().focus();
  const buttons: { key: string; icon: LucideIcon; active?: boolean; disabled?: boolean; run: () => void }[] =
    [
      { key: "h2", icon: Heading2, active: state.h2, run: () => chain().toggleHeading({ level: 2 }).run() },
      { key: "h3", icon: Heading3, active: state.h3, run: () => chain().toggleHeading({ level: 3 }).run() },
      { key: "bold", icon: Bold, active: state.bold, run: () => chain().toggleBold().run() },
      { key: "italic", icon: Italic, active: state.italic, run: () => chain().toggleItalic().run() },
      { key: "link", icon: Link2, active: state.link, run: () => setLinkOpen(true) },
      { key: "bullet", icon: List, active: state.bullet, run: () => chain().toggleBulletList().run() },
      {
        key: "ordered",
        icon: ListOrdered,
        active: state.ordered,
        run: () => chain().toggleOrderedList().run(),
      },
      { key: "quote", icon: Quote, active: state.quote, run: () => chain().toggleBlockquote().run() },
      { key: "undo", icon: Undo2, disabled: !state.undo, run: () => chain().undo().run() },
      { key: "redo", icon: Redo2, disabled: !state.redo, run: () => chain().redo().run() },
    ];

  return (
    <>
      <div
        role="toolbar"
        aria-label={t("toolbar")}
        className="flex gap-1 overflow-x-auto border-b border-neutral-200 px-2 py-1.5"
      >
        {buttons.map(({ key, icon: Icon, active, disabled, run }) => (
          <button
            key={key}
            type="button"
            title={t(key)}
            aria-label={t(key)}
            aria-pressed={active === undefined ? undefined : active}
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={run}
            className={cn(
              "inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-neutral-700 hover:bg-neutral-100 disabled:opacity-40 sm:size-9",
              active && "bg-brand-50 text-brand-700",
              key === "undo" && "ms-auto",
            )}
          >
            <Icon className="size-[18px]" aria-hidden />
          </button>
        ))}
      </div>
      <LinkDialog editor={editor} open={linkOpen} onOpenChange={setLinkOpen} />
    </>
  );
}

function LinkDialog({
  editor,
  open,
  onOpenChange,
}: {
  editor: Editor;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("events.editor");
  const [url, setUrl] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- start from the current link on open
      setUrl((editor.getAttributes("link").href as string | undefined) ?? "");
      setError(false);
    }
  }, [open, editor]);

  return (
    <Modal open={open} onOpenChange={onOpenChange} title={t("linkTitle")}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const href = url.trim();
          if (!/^(https:\/\/\S+|mailto:\S+)$/i.test(href)) {
            setError(true);
            return;
          }
          const chain = editor.chain().focus().extendMarkRange("link");
          if (editor.state.selection.empty && !editor.isActive("link")) {
            chain
              .insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] })
              .run();
          } else {
            chain.setLink({ href }).run();
          }
          onOpenChange(false);
        }}
      >
        <label className="flex flex-col gap-1 text-sm font-medium text-neutral-700">
          {t("linkUrl")}
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://"
            dir="ltr"
            autoFocus
            className="min-h-11 rounded-xl border border-neutral-300 px-3 text-[15px] font-normal"
          />
        </label>
        {error && <p className="text-sm text-red-700">{t("linkInvalid")}</p>}
        <div className="flex flex-wrap justify-end gap-3">
          {editor.isActive("link") && (
            <button
              type="button"
              className={secondaryButton}
              onClick={() => {
                editor.chain().focus().extendMarkRange("link").unsetLink().run();
                onOpenChange(false);
              }}
            >
              {t("linkRemove")}
            </button>
          )}
          <button type="submit" className={primaryButton}>
            {t("linkApply")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
