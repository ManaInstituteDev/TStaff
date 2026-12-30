import React, { useEffect, useRef } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  RemoveFormatting,
  Underline,
} from "lucide-react";

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  placeholder = "متن مقاله خود را اینجا بنویسید...",
}) => {
  const editorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (el.innerHTML !== value) {
      el.innerHTML = value;
    }
  }, [value]);

  const exec = (command: string, commandValue?: string) => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    document.execCommand(command, false, commandValue);
    onChange(el.innerHTML);
  };

  const insertLink = () => {
    const url = window.prompt("آدرس لینک را وارد کنید (با https:// یا http://):", "https://");
    if (!url) return;
    const trimmed = url.trim();
    if (!/^(https?:\/\/|mailto:)/i.test(trimmed)) {
      window.alert("آدرس لینک باید با https:// یا http:// یا mailto: شروع شود.");
      return;
    }
    exec("createLink", trimmed);
  };

  const toolbarBtn =
    "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-[#294749] transition hover:border-[#355657]/20 hover:bg-[#dcebea]";

  return (
    <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-white focus-within:border-[#355657]">
      <div
        role="toolbar"
        aria-label="ابزارهای ویرایش متن"
        className="flex flex-wrap items-center gap-1 border-b border-[var(--line)] bg-[#edf6f6] p-2"
      >
        <button
          type="button"
          title="بولد (ضخیم)"
          className={toolbarBtn}
          onMouseDown={(e) => {
            e.preventDefault();
            exec("bold");
          }}
        >
          <Bold className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="ایتالیک (کج)"
          className={toolbarBtn}
          onMouseDown={(e) => {
            e.preventDefault();
            exec("italic");
          }}
        >
          <Italic className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="زیرخط"
          className={toolbarBtn}
          onMouseDown={(e) => {
            e.preventDefault();
            exec("underline");
          }}
        >
          <Underline className="h-4 w-4" />
        </button>

        <span className="mx-1 h-5 w-px bg-[var(--line)]" aria-hidden="true" />

        <button
          type="button"
          title="تیتر ۲"
          className={toolbarBtn}
          onMouseDown={(e) => {
            e.preventDefault();
            exec("formatBlock", "<h2>");
          }}
        >
          <Heading2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="تیتر ۳"
          className={toolbarBtn}
          onMouseDown={(e) => {
            e.preventDefault();
            exec("formatBlock", "<h3>");
          }}
        >
          <Heading3 className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="نقل‌قول"
          className={toolbarBtn}
          onMouseDown={(e) => {
            e.preventDefault();
            exec("formatBlock", "<blockquote>");
          }}
        >
          <Quote className="h-4 w-4" />
        </button>

        <span className="mx-1 h-5 w-px bg-[var(--line)]" aria-hidden="true" />

        <button
          type="button"
          title="فهرست نقطه‌ای"
          className={toolbarBtn}
          onMouseDown={(e) => {
            e.preventDefault();
            exec("insertUnorderedList");
          }}
        >
          <List className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="فهرست شماره‌دار"
          className={toolbarBtn}
          onMouseDown={(e) => {
            e.preventDefault();
            exec("insertOrderedList");
          }}
        >
          <ListOrdered className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="ساخت لینک"
          className={toolbarBtn}
          onMouseDown={(e) => {
            e.preventDefault();
            insertLink();
          }}
        >
          <Link2 className="h-4 w-4" />
        </button>

        <span className="mx-1 h-5 w-px bg-[var(--line)]" aria-hidden="true" />

        <button
          type="button"
          title="راست‌چین"
          className={toolbarBtn}
          onMouseDown={(e) => {
            e.preventDefault();
            exec("justifyRight");
          }}
        >
          <AlignRight className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="وسط‌چین"
          className={toolbarBtn}
          onMouseDown={(e) => {
            e.preventDefault();
            exec("justifyCenter");
          }}
        >
          <AlignCenter className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="چپ‌چین"
          className={toolbarBtn}
          onMouseDown={(e) => {
            e.preventDefault();
            exec("justifyLeft");
          }}
        >
          <AlignLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="پاک‌سازی قالب‌بندی"
          className={toolbarBtn}
          onMouseDown={(e) => {
            e.preventDefault();
            exec("removeFormat");
          }}
        >
          <RemoveFormatting className="h-4 w-4" />
        </button>
      </div>

      <div
        ref={editorRef}
        contentEditable
        dir="rtl"
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onInput={(e) => onChange((e.currentTarget as HTMLDivElement).innerHTML)}
        className="magazine-editor min-h-[260px] p-4 text-sm leading-8 text-[#162F48] focus:outline-none [&_a]:text-[#087674] [&_a]:underline [&_blockquote]:my-3 [&_blockquote]:border-r-4 [&_blockquote]:border-[#355657]/40 [&_blockquote]:bg-[#edf6f6]/50 [&_blockquote]:py-2 [&_blockquote]:pr-4 [&_h2]:my-3 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:my-2 [&_h3]:text-lg [&_h3]:font-bold [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pr-6 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pr-6"
      />
    </div>
  );
};
