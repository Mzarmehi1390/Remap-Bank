import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { CmsBlock } from "@/lib/cms-validation";
import type { CmsMedia } from "@/lib/cms-api";

const sel =
  "h-9 w-full rounded-none border border-ink/40 bg-background px-2 text-sm focus-visible:outline-none focus-visible:border-primary";

const BLOCK_LABELS: Record<CmsBlock["type"], string> = {
  paragraph: "پاراگراف",
  heading: "سرفصل",
  list: "لیست",
  quote: "نقل‌قول",
  code: "بلوک کد",
  image: "تصویر",
  table: "جدول",
};

function newBlock(type: CmsBlock["type"]): CmsBlock {
  switch (type) {
    case "paragraph":
      return { type: "paragraph", text: "" };
    case "heading":
      return { type: "heading", level: 2, text: "" };
    case "list":
      return { type: "list", ordered: false, items: [""] };
    case "quote":
      return { type: "quote", text: "" };
    case "code":
      return { type: "code", language: "", text: "" };
    case "image":
      return { type: "image", mediaId: "", alt: "", caption: "" };
    case "table":
      return { type: "table", headers: ["ستون ۱", "ستون ۲"], rows: [["", ""]] };
  }
}

const ADD_ORDER: CmsBlock["type"][] = [
  "paragraph",
  "heading",
  "list",
  "quote",
  "image",
  "code",
  "table",
];

export function RichEditor({
  blocks,
  onChange,
  media,
}: {
  blocks: CmsBlock[];
  onChange: (blocks: CmsBlock[]) => void;
  media: CmsMedia[];
}) {
  const images = media.filter((m) => m.mime.startsWith("image/"));
  const update = (i: number, next: CmsBlock) =>
    onChange(blocks.map((b, j) => (j === i ? next : b)));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= blocks.length) return;
    const copy = [...blocks];
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
    onChange(copy);
  };
  const remove = (i: number) => onChange(blocks.filter((_, j) => j !== i));
  const add = (type: CmsBlock["type"]) => onChange([...blocks, newBlock(type)]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5 border border-dashed border-ink/30 bg-background p-2">
        <span className="eyebrow me-1">Add block / افزودن بلوک</span>
        {ADD_ORDER.map((t) => (
          <Button
            key={t}
            type="button"
            size="sm"
            variant="outline"
            className="rounded-none border-ink/40"
            onClick={() => add(t)}
          >
            <Plus className="size-3.5" /> {BLOCK_LABELS[t]}
          </Button>
        ))}
      </div>

      {blocks.length === 0 && (
        <p className="border border-dashed border-ink/30 p-6 text-center text-sm text-muted-foreground">
          هنوز بلوکی اضافه نشده است. از دکمه‌های بالا استفاده کنید.
        </p>
      )}

      {blocks.map((b, i) => (
        <div key={i} className="card-tech p-3">
          <div className="mb-2 flex items-center justify-between gap-2 border-b border-ink/10 pb-2">
            <div className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
              <span className="text-primary">{String(i + 1).padStart(2, "0")}</span>
              <span>{BLOCK_LABELS[b.type]}</span>
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-7 rounded-none"
                aria-label="انتقال به بالا"
                disabled={i === 0}
                onClick={() => move(i, -1)}
              >
                <ArrowUp className="size-3.5" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-7 rounded-none"
                aria-label="انتقال به پایین"
                disabled={i === blocks.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown className="size-3.5" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-7 rounded-none text-destructive hover:text-destructive"
                aria-label="حذف بلوک"
                onClick={() => remove(i)}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          </div>

          {b.type === "paragraph" && (
            <div className="space-y-1">
              <Textarea
                aria-label="متن پاراگراف"
                rows={3}
                value={b.text}
                onChange={(e) => update(i, { ...b, text: e.target.value })}
                placeholder="متن پاراگراف… برای لینک: [متن لینک](/shop) — پررنگ: **متن** — کد: `x`"
              />
            </div>
          )}

          {b.type === "heading" && (
            <div className="grid gap-2 sm:grid-cols-[140px_1fr]">
              <select
                aria-label="سطح سرفصل"
                className={sel}
                value={b.level}
                onChange={(e) => update(i, { ...b, level: Number(e.target.value) as 2 | 3 | 4 })}
              >
                <option value={2}>H2</option>
                <option value={3}>H3</option>
                <option value={4}>H4</option>
              </select>
              <Input
                aria-label="متن سرفصل"
                value={b.text}
                onChange={(e) => update(i, { ...b, text: e.target.value })}
                placeholder="متن سرفصل"
              />
            </div>
          )}

          {b.type === "list" && (
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={b.ordered}
                  onChange={(e) => update(i, { ...b, ordered: e.target.checked })}
                />
                لیست شماره‌دار
              </label>
              {b.items.map((it, j) => (
                <div key={j} className="flex items-center gap-2">
                  <Input
                    aria-label={`آیتم ${j + 1}`}
                    value={it}
                    onChange={(e) =>
                      update(i, {
                        ...b,
                        items: b.items.map((x, k) => (k === j ? e.target.value : x)),
                      })
                    }
                    placeholder={`آیتم ${j + 1}`}
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-8 shrink-0 rounded-none text-destructive"
                    aria-label="حذف آیتم"
                    onClick={() => update(i, { ...b, items: b.items.filter((_, k) => k !== j) })}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-none border-ink/40"
                onClick={() => update(i, { ...b, items: [...b.items, ""] })}
              >
                <Plus className="size-3.5" /> آیتم جدید
              </Button>
            </div>
          )}

          {b.type === "quote" && (
            <Textarea
              aria-label="متن نقل‌قول"
              rows={2}
              value={b.text}
              onChange={(e) => update(i, { ...b, text: e.target.value })}
              placeholder="متن نقل‌قول…"
            />
          )}

          {b.type === "code" && (
            <div className="space-y-2">
              <Input
                aria-label="زبان کد"
                dir="ltr"
                value={b.language ?? ""}
                onChange={(e) => update(i, { ...b, language: e.target.value })}
                placeholder="language (e.g. bash)"
              />
              <Textarea
                aria-label="کد"
                dir="ltr"
                rows={4}
                className="font-mono text-xs"
                value={b.text}
                onChange={(e) => update(i, { ...b, text: e.target.value })}
                placeholder="code…"
              />
            </div>
          )}

          {b.type === "image" && (
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <select
                  aria-label="انتخاب تصویر از کتابخانه"
                  className={sel}
                  value={b.mediaId}
                  onChange={(e) => update(i, { ...b, mediaId: e.target.value })}
                >
                  <option value="">— انتخاب از کتابخانه رسانه —</option>
                  {images.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title || m.filename} ({m.width ?? "?"}×{m.height ?? "?"})
                    </option>
                  ))}
                </select>
              </div>
              <Input
                aria-label="متن جایگزین تصویر (alt)"
                value={b.alt ?? ""}
                onChange={(e) => update(i, { ...b, alt: e.target.value })}
                placeholder="متن جایگزین (alt) — اگر خالی باشد از alt کتابخانه استفاده می‌شود"
              />
              <Input
                aria-label="توضیح زیر تصویر"
                value={b.caption ?? ""}
                onChange={(e) => update(i, { ...b, caption: e.target.value })}
                placeholder="توضیح زیر تصویر (اختیاری)"
              />
              {b.mediaId && images.find((m) => m.id === b.mediaId) && (
                <div className="sm:col-span-2">
                  <img
                    src={images.find((m) => m.id === b.mediaId)!.url}
                    alt=""
                    className="max-h-36 w-auto border border-ink/20 bg-card"
                  />
                </div>
              )}
            </div>
          )}

          {b.type === "table" && (
            <div className="space-y-2 overflow-x-auto">
              <div className="flex gap-2">
                {b.headers.map((hd, j) => (
                  <Input
                    key={j}
                    aria-label={`سرستون ${j + 1}`}
                    className="min-w-28"
                    value={hd}
                    onChange={(e) =>
                      update(i, {
                        ...b,
                        headers: b.headers.map((x, k) => (k === j ? e.target.value : x)),
                      })
                    }
                    placeholder={`سرستون ${j + 1}`}
                  />
                ))}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="shrink-0 rounded-none"
                  onClick={() =>
                    update(i, {
                      ...b,
                      headers: [...b.headers, `ستون ${b.headers.length + 1}`],
                      rows: b.rows.map((r) => [...r, ""]),
                    })
                  }
                >
                  <Plus className="size-3.5" /> ستون
                </Button>
              </div>
              {b.rows.map((row, r) => (
                <div key={r} className="flex items-center gap-2">
                  {row.map((cell, c) => (
                    <Input
                      key={c}
                      aria-label={`سلول ردیف ${r + 1} ستون ${c + 1}`}
                      className="min-w-28"
                      value={cell}
                      onChange={(e) =>
                        update(i, {
                          ...b,
                          rows: b.rows.map((rw, k) =>
                            k === r ? rw.map((x, kk) => (kk === c ? e.target.value : x)) : rw,
                          ),
                        })
                      }
                    />
                  ))}
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-8 shrink-0 rounded-none text-destructive"
                    aria-label="حذف ردیف"
                    onClick={() => update(i, { ...b, rows: b.rows.filter((_, k) => k !== r) })}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-none border-ink/40"
                onClick={() => update(i, { ...b, rows: [...b.rows, b.headers.map(() => "")] })}
              >
                <Plus className="size-3.5" /> ردیف جدید
              </Button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
