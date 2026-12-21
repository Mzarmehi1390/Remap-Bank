import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { apiCmsDeleteMenu, apiCmsListMenus, apiCmsSaveMenu, type CmsMenu } from "@/lib/cms-api";

export const Route = createFileRoute("/_authenticated/admin/cms/menus")({
  component: AdminCmsMenus,
});

type MenuDraft = {
  id: string | null;
  name: string;
  location: "header" | "footer" | null;
  items: { label: string; url: string }[];
};

const sel = "h-9 w-full rounded-none border border-ink/40 bg-background px-2 text-sm";
const locationFa: Record<string, string> = { header: "سربرگ سایت", footer: "پابرگ سایت" };

function AdminCmsMenus() {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<MenuDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const list = useQuery({ queryKey: ["cms-menus"], queryFn: apiCmsListMenus });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["cms-menus"] });
    void qc.invalidateQueries({ queryKey: ["cms-navigation"] });
  };

  function editMenu(m: CmsMenu) {
    setDraft({
      id: m.id,
      name: m.name,
      location: m.location,
      items: m.items.map((i) => ({ label: i.label, url: i.url })),
    });
  }

  function addItem() {
    if (!draft) return;
    setDraft({ ...draft, items: [...draft.items, { label: "", url: "" }] });
  }

  function moveItem(i: number, dir: -1 | 1) {
    if (!draft) return;
    const j = i + dir;
    if (j < 0 || j >= draft.items.length) return;
    const items = [...draft.items];
    [items[i], items[j]] = [items[j]!, items[i]!];
    setDraft({ ...draft, items });
  }

  async function save() {
    if (!draft) return;
    if (draft.name.trim().length < 2) return void toast.error("نام منو را وارد کنید");
    setSaving(true);
    try {
      await apiCmsSaveMenu({
        id: draft.id,
        name: draft.name.trim(),
        location: draft.location,
        items: draft.items,
      });
      toast.success("منو ذخیره شد");
      setDraft(null);
      refresh();
    } catch (e) {
      toast.error((e as Error).message || "ذخیره منو ناموفق بود");
    } finally {
      setSaving(false);
    }
  }

  async function removeMenu(m: CmsMenu) {
    if (
      !confirm(
        `حذف منوی «${m.name}»؟ با حذف منوی سربرگ یا پابرگ، ناوبری به حالت پیش‌فرض برمی‌گردد.`,
      )
    )
      return;
    try {
      await apiCmsDeleteMenu(m.id);
      toast.success("منو حذف شد");
      refresh();
    } catch (e) {
      toast.error((e as Error).message || "حذف ناموفق بود");
    }
  }

  if (draft) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink pb-4">
          <div>
            <div className="eyebrow flex items-center gap-3">
              <span className="h-px w-8 bg-primary" /> CMS / MENUS
            </div>
            <h1 className="mt-1.5 font-display text-2xl font-bold">
              {draft.id ? "ویرایش منو" : "منوی جدید"}
            </h1>
          </div>
          <Button variant="ghost" className="rounded-none" onClick={() => setDraft(null)}>
            انصراف
          </Button>
        </div>

        <div className="card-tech grid gap-3 p-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="menu-name">نام منو *</Label>
            <Input
              id="menu-name"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              placeholder="منوی اصلی"
            />
          </div>
          <div>
            <Label htmlFor="menu-location">مکان نمایش</Label>
            <select
              id="menu-location"
              className={sel}
              value={draft.location ?? ""}
              onChange={(e) =>
                setDraft({ ...draft, location: (e.target.value || null) as MenuDraft["location"] })
              }
            >
              <option value="">— بدون مکان (فقط نگهداری) —</option>
              <option value="header">سربرگ سایت (Header)</option>
              <option value="footer">پابرگ سایت (Footer)</option>
            </select>
            <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
              هر مکان فقط یک منو دارد. وقتی منویی به سربرگ یا پابرگ اختصاص یابد، ناوبری عمومی از
              همین منو خوانده می‌شود؛ در غیر این صورت ناوبری ثابت فعلی سایت نمایش داده می‌شود.
            </p>
          </div>
        </div>

        <div className="card-tech space-y-2 p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold">آیتم‌های منو</h2>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-none border-ink/40"
              onClick={addItem}
            >
              <Plus className="size-3.5" /> افزودن آیتم
            </Button>
          </div>
          {draft.items.length === 0 && (
            <p className="border border-dashed border-ink/25 p-4 text-center text-sm text-muted-foreground">
              آیتمی وجود ندارد. منوی خالی جایگزین ناوبری پیش‌فرض نمی‌شود.
            </p>
          )}
          {draft.items.map((it, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
              <span className="w-6 shrink-0 font-mono text-[11px] text-primary">
                {String(i + 1).padStart(2, "0")}
              </span>
              <Input
                aria-label={`عنوان آیتم ${i + 1}`}
                placeholder="عنوان (مثلاً مجله)"
                value={it.label}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    items: draft.items.map((x, k) =>
                      k === i ? { ...x, label: e.target.value } : x,
                    ),
                  })
                }
              />
              <Input
                aria-label={`آدرس آیتم ${i + 1}`}
                dir="ltr"
                placeholder="/blog یا https://…"
                value={it.url}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    items: draft.items.map((x, k) => (k === i ? { ...x, url: e.target.value } : x)),
                  })
                }
              />
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8 rounded-none"
                  aria-label="انتقال به بالا"
                  disabled={i === 0}
                  onClick={() => moveItem(i, -1)}
                >
                  <ArrowUp className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8 rounded-none"
                  aria-label="انتقال به پایین"
                  disabled={i === draft.items.length - 1}
                  onClick={() => moveItem(i, 1)}
                >
                  <ArrowDown className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8 rounded-none text-destructive hover:text-destructive"
                  aria-label="حذف آیتم"
                  onClick={() =>
                    setDraft({ ...draft, items: draft.items.filter((_, k) => k !== i) })
                  }
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>

        <Button className="w-full rounded-none sm:w-auto" disabled={saving} onClick={save}>
          {saving ? "در حال ذخیره…" : "ذخیره منو"}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-ink pb-4">
        <div>
          <div className="eyebrow flex items-center gap-3">
            <span className="h-px w-8 bg-primary" /> CMS / MENUS
          </div>
          <h1 className="mt-1.5 font-display text-3xl font-bold">منوها</h1>
        </div>
        <Button
          className="rounded-none"
          onClick={() =>
            setDraft({ id: null, name: "", location: null, items: [{ label: "", url: "" }] })
          }
        >
          منوی جدید
        </Button>
      </div>

      {list.error ? (
        <p className="text-destructive">بارگذاری منوها ناموفق بود.</p>
      ) : list.isLoading ? (
        <Skeleton className="h-40 rounded-none" />
      ) : !list.data?.length ? (
        <div className="card-tech p-8 text-center text-muted-foreground">
          هنوز منویی ساخته نشده است. ناوبری سایت فعلاً از منوی ثابت داخلی استفاده می‌کند.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.data.map((m) => (
            <div key={m.id} className="card-tech p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold">{m.name}</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {m.location ? `اختصاص‌یافته به: ${locationFa[m.location]}` : "بدون مکان نمایش"}
                  </p>
                </div>
                <span className="border border-ink/25 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                  {m.items.length} ITEMS
                </span>
              </div>
              <ul className="mt-3 space-y-1 border-t border-ink/10 pt-3 text-sm">
                {m.items.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-2">
                    <span className="truncate">{i.label}</span>
                    <span
                      className="truncate font-mono text-[11px] text-muted-foreground"
                      dir="ltr"
                    >
                      {i.url}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex gap-1.5 border-t border-ink/10 pt-3">
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-none border-ink/40"
                  onClick={() => editMenu(m)}
                >
                  ویرایش
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-none text-destructive hover:text-destructive"
                  onClick={() => removeMenu(m)}
                >
                  حذف
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
