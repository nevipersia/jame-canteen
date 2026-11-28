"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Camera,
  ChevronRight,
  LoaderCircle,
  Plus,
  Tags,
} from "lucide-react";
import * as actions from "@/app/admin/(staff)/menu/actions";
import { StaffHeader } from "@/components/staff/staff-nav";
import { ConfirmSheet, Sheet } from "@/components/ui/sheet";
import { peso } from "@/lib/format";
import { resizeImage } from "@/lib/resize-image";
import type { AdminCategory, AdminItem } from "@/lib/staff-menu";
import { createClient } from "@/lib/supabase/client";

type MenuData = { categories: AdminCategory[]; items: AdminItem[] };
type Result = Awaited<ReturnType<typeof actions.saveItem>>;

export function MenuManager({ initial }: { initial: MenuData }) {
  const [data, setData] = useState(initial);
  const active = data.categories.filter((c) => !c.is_archived);
  const [catId, setCatId] = useState<string | null>(active[0]?.id ?? null);
  const [editing, setEditing] = useState<AdminItem | "new" | null>(null);
  const [managingCats, setManagingCats] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  const [pendingToggle, setPendingToggle] = useState<string | null>(null);

  const currentCat = active.find((c) => c.id === catId) ?? active[0] ?? null;
  const live = data.items.filter((i) => !i.is_archived);
  const items = live.filter((i) => i.category_id === currentCat?.id);
  const archived = data.items.filter((i) => i.is_archived);

  function show(text: string, undo?: () => void) {
    setToast({ text, undo });
    window.setTimeout(() => setToast((t) => (t?.text === text ? null : t)), 5000);
  }

  async function apply(p: Promise<Result>, success?: string, undo?: () => void): Promise<string | null> {
    const res = await p;
    if (!res.ok) {
      show(res.error);
      return res.error;
    }
    setData(res.data);
    if (success) show(success, undo);
    return null;
  }

  async function toggle(item: AdminItem) {
    const next = !item.is_available;
    setPendingToggle(item.id);
    setData((d) => ({ ...d, items: d.items.map((i) => (i.id === item.id ? { ...i, is_available: next } : i)) }));
    await apply(
      actions.setAvailable(item.id, next),
      next ? `${item.name} is back on` : `${item.name} marked sold out`,
      () => void apply(actions.setAvailable(item.id, !next)),
    );
    setPendingToggle(null);
  }

  return (
    <div className="flex flex-1 flex-col">
      <StaffHeader
        title="Menu"
        action={
          <button
            type="button"
            onClick={() => setEditing("new")}
            disabled={active.length === 0}
            className="flex items-center gap-1 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
          >
            <Plus className="size-4" aria-hidden /> Add item
          </button>
        }
      />

      <div className="flex items-center gap-2 border-b border-line bg-white py-2.5 pl-3">
        <nav aria-label="Categories" className="no-scrollbar flex flex-1 gap-2 overflow-x-auto">
          {active.map((c) => {
            const n = live.filter((i) => i.category_id === c.id).length;
            const on = c.id === currentCat?.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCatId(c.id)}
                aria-current={on ? "true" : undefined}
                className={`shrink-0 rounded-full border px-3 py-1 text-sm ${
                  on ? "border-brand bg-brand text-white" : "border-line bg-white text-ink-soft"
                }`}
              >
                {c.name} · {n}
              </button>
            );
          })}
        </nav>
        <button
          type="button"
          onClick={() => setManagingCats(true)}
          aria-label="Manage categories"
          className="shrink-0 border-l border-line px-3 text-ink-soft"
        >
          <Tags className="size-5" aria-hidden />
        </button>
      </div>

      {active.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <p className="font-medium">Start with a category</p>
          <p className="mt-1 text-sm text-muted">Categories group the menu, like Rice meals or Drinks.</p>
          <button
            type="button"
            onClick={() => setManagingCats(true)}
            className="mt-4 rounded-xl bg-brand px-5 py-2.5 font-medium text-white"
          >
            Add a category
          </button>
        </div>
      ) : items.length === 0 ? (
        <p className="px-6 py-14 text-center text-sm text-muted">No items in {currentCat?.name} yet. Tap Add item.</p>
      ) : (
        <>
          <div className="flex justify-between px-4 pt-2 pb-1 text-xs text-muted">
            <span>Item</span>
            <span className="pr-7">Available</span>
          </div>
          <ul>
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 border-b border-line px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => setEditing(item)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  {item.image_url ? (
                    <Image
                      src={item.image_url}
                      alt=""
                      width={44}
                      height={44}
                      className={`size-11 shrink-0 rounded-lg object-cover ${item.is_available ? "" : "opacity-50 grayscale"}`}
                    />
                  ) : null}
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{item.name}</span>
                    <span className={`text-sm ${item.is_available ? "text-muted" : "text-danger"}`}>
                      {peso(item.price_cents)}
                      {!item.is_available && " · sold out"}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={item.is_available}
                  aria-label={`${item.name} available`}
                  disabled={pendingToggle === item.id}
                  onClick={() => toggle(item)}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    item.is_available ? "bg-brand" : "bg-line"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition-all ${
                      item.is_available ? "right-0.5" : "left-0.5"
                    }`}
                  />
                </button>
                <button type="button" onClick={() => setEditing(item)} aria-label={`Edit ${item.name}`} className="text-muted">
                  <ChevronRight className="size-5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {archived.length > 0 && (
        <section className="mt-6 px-4 pb-6">
          <button type="button" onClick={() => setShowArchived((s) => !s)} className="text-sm text-ink-soft underline">
            {showArchived ? "Hide" : "Show"} archived items ({archived.length})
          </button>
          {showArchived && (
            <ul className="mt-2 rounded-xl border border-line bg-white">
              {archived.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 border-b border-line px-3 py-2 last:border-0">
                  <span className="text-sm text-muted">
                    {item.name} · {peso(item.price_cents)}
                  </span>
                  <button
                    type="button"
                    onClick={() => apply(actions.setItemArchived(item.id, false), `${item.name} is back on the menu`)}
                    className="text-sm font-medium text-brand-dark"
                  >
                    Restore
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {editing && (
        <ItemSheet
          item={editing === "new" ? null : editing}
          categories={active}
          defaultCategoryId={currentCat?.id ?? ""}
          onClose={() => setEditing(null)}
          onSaved={(d, msg) => {
            setData(d);
            setEditing(null);
            show(msg);
          }}
        />
      )}

      {managingCats && (
        <CategoriesSheet
          data={data}
          onClose={() => setManagingCats(false)}
          apply={(p, msg) => apply(p, msg)}
        />
      )}

      {toast && (
        <div
          role="status"
          className="fixed inset-x-0 bottom-20 z-[60] mx-auto flex w-fit max-w-[90vw] items-center gap-3 rounded-xl bg-ink px-4 py-2.5 text-sm text-cream"
        >
          {toast.text}
          {toast.undo && (
            <button
              type="button"
              onClick={() => {
                toast.undo?.();
                setToast(null);
              }}
              className="font-medium text-brand-tint underline"
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function ItemSheet({
  item,
  categories,
  defaultCategoryId,
  onClose,
  onSaved,
}: {
  item: AdminItem | null;
  categories: AdminCategory[];
  defaultCategoryId: string;
  onClose: () => void;
  onSaved: (data: MenuData, message: string) => void;
}) {
  const [name, setName] = useState(item?.name ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [price, setPrice] = useState(item ? String(item.price_cents / 100) : "");
  const [categoryId, setCategoryId] = useState(item?.category_id ?? defaultCategoryId);
  const [imagePath, setImagePath] = useState<string | null>(item?.image_path ?? null);
  const [preview, setPreview] = useState<string | null>(item?.image_url ?? null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // Photos uploaded in this sheet but not saved get cleaned up on close.
  const uploaded = useRef<string[]>([]);

  async function pick(file: File) {
    setError(null);
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      setError("Choose a JPG, PNG or WebP photo.");
      return;
    }
    setUploading(true);
    try {
      const { blob, ext, type } = await resizeImage(file);
      const path = `${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await createClient()
        .storage.from("menu-images")
        .upload(path, blob, { contentType: type, cacheControl: "31536000" });
      if (upErr) throw upErr;
      uploaded.current.push(path);
      setImagePath(path);
      setPreview(URL.createObjectURL(blob));
    } catch {
      setError("The photo didn't upload. Try again.");
    }
    setUploading(false);
  }

  function close(saved: boolean) {
    const leftover = uploaded.current.filter((p) => !(saved && p === imagePath));
    if (leftover.length) void createClient().storage.from("menu-images").remove(leftover);
    onClose();
  }

  async function save() {
    setSaving(true);
    setError(null);
    const res = await actions.saveItem({
      id: item?.id ?? null,
      categoryId,
      name,
      description,
      pricePesos: price,
      imagePath,
    });
    setSaving(false);
    if (!res.ok) return setError(res.error);
    const leftover = uploaded.current.filter((p) => p !== imagePath);
    if (leftover.length) void createClient().storage.from("menu-images").remove(leftover);
    onSaved(res.data, item ? `${name.trim()} saved` : `${name.trim()} added`);
  }

  async function archive() {
    if (!item) return;
    setSaving(true);
    const res = await actions.setItemArchived(item.id, true);
    setSaving(false);
    if (!res.ok) {
      setConfirmArchive(false);
      return setError(res.error);
    }
    onSaved(res.data, `${item.name} archived`);
  }

  const field = "mt-1 w-full rounded-lg border border-line bg-white px-3 text-base outline-none focus:border-brand";

  return (
    <>
      <Sheet title={item ? "Edit item" : "Add item"} onClose={() => close(false)} busy={saving}>
        <div className="mt-3 flex gap-3">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            id="item-photo"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void pick(f);
            }}
          />
          {preview ? (
            <div className="flex shrink-0 flex-col items-center gap-1">
              {/* eslint-disable-next-line @next/next/no-img-element -- local preview or storage URL */}
              <img src={preview} alt="" className="size-20 rounded-xl object-cover" />
              <div className="flex gap-2 text-xs">
                <label htmlFor="item-photo" className="cursor-pointer text-brand-dark underline">
                  Change
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setImagePath(null);
                    setPreview(null);
                  }}
                  className="text-danger underline"
                >
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <label
              htmlFor="item-photo"
              className="flex size-20 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border-[1.5px] border-dashed border-brand/60 bg-cream text-xs text-brand-dark"
            >
              {uploading ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <Camera className="size-5" aria-hidden />}
              {uploading ? "Uploading" : "Add photo"}
              {!uploading && <span className="text-[10px] text-muted">optional</span>}
            </label>
          )}
          <div className="flex-1">
            <label className="block text-xs text-muted">
              Name
              <input value={name} maxLength={60} onChange={(e) => { setError(null); setName(e.target.value); }} className={`${field} h-10`} placeholder="Chicken adobo" />
            </label>
            <div className="mt-2 flex gap-2">
              <label className="block w-24 text-xs text-muted">
                Price (₱)
                <input
                  value={price}
                  inputMode="decimal"
                  onChange={(e) => { setError(null); setPrice(e.target.value.replace(/[^0-9.]/g, "")); }}
                  className={`${field} h-10`}
                  placeholder="85"
                />
              </label>
              <label className="block flex-1 text-xs text-muted">
                Category
                <select value={categoryId} onChange={(e) => { setError(null); setCategoryId(e.target.value); }} className={`${field} h-10 px-2`}>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        </div>
        <label className="mt-3 block text-xs text-muted">
          Description (optional)
          <input
            value={description}
            maxLength={200}
            onChange={(e) => { setError(null); setDescription(e.target.value); }}
            className={`${field} h-10`}
            placeholder="With rice and egg"
          />
        </label>

        {error && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {error}
          </p>
        )}

        <div className="mt-4 flex gap-2">
          {item ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => setConfirmArchive(true)}
              className="h-12 flex-1 rounded-xl border border-line font-medium text-danger disabled:opacity-50"
            >
              Archive
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => close(false)}
              className="h-12 flex-1 rounded-xl border border-line font-medium disabled:opacity-50"
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            disabled={saving || uploading}
            onClick={save}
            className="flex h-12 flex-[2] items-center justify-center gap-2 rounded-xl bg-brand font-medium text-white disabled:opacity-70"
          >
            {saving && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
            {item ? "Save" : "Add to menu"}
          </button>
        </div>
      </Sheet>

      {confirmArchive && item && (
        <ConfirmSheet
          title={`Archive ${item.name}?`}
          body="It disappears from the menu. Past orders keep it, and you can restore it anytime from Archived items."
          confirmLabel="Archive"
          cancelLabel="Keep it"
          danger
          busy={saving}
          onConfirm={archive}
          onCancel={() => setConfirmArchive(false)}
        />
      )}
    </>
  );
}

function CategoriesSheet({
  data,
  onClose,
  apply,
}: {
  data: MenuData;
  onClose: () => void;
  apply: (p: Promise<Result>, msg?: string) => Promise<string | null>;
}) {
  const active = data.categories.filter((c) => !c.is_archived);
  const archived = data.categories.filter((c) => c.is_archived);
  const [newName, setNewName] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(p: Promise<Result>, msg?: string) {
    setBusy(true);
    setError(null);
    const err = await apply(p, msg);
    setBusy(false);
    if (err) setError(err);
    return err;
  }

  function move(index: number, dir: -1 | 1) {
    const ids = active.map((c) => c.id);
    const j = index + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[index], ids[j]] = [ids[j], ids[index]];
    void run(actions.reorderCategories(ids));
  }

  return (
    <Sheet title="Categories" onClose={onClose} busy={busy}>
      <p className="mt-0.5 text-xs text-muted">Order here is the order on the guest menu.</p>
      <ul className="mt-3 rounded-xl border border-line">
        {active.map((c, i) => (
          <li key={c.id} className="flex items-center gap-2 border-b border-line px-2 py-1.5 last:border-0">
            <div className="flex flex-col">
              <button type="button" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label={`Move ${c.name} up`} className="p-0.5 text-muted disabled:opacity-30">
                <ArrowUp className="size-4" aria-hidden />
              </button>
              <button type="button" disabled={busy || i === active.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${c.name} down`} className="p-0.5 text-muted disabled:opacity-30">
                <ArrowDown className="size-4" aria-hidden />
              </button>
            </div>
            {renaming?.id === c.id ? (
              <form
                className="flex flex-1 gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const err = await run(actions.saveCategory(c.id, renaming.name), "Category renamed");
                  if (!err) setRenaming(null);
                }}
              >
                <input
                  autoFocus
                  value={renaming.name}
                  maxLength={40}
                  onChange={(e) => { setError(null); setRenaming({ id: c.id, name: e.target.value }); }}
                  className="h-9 flex-1 rounded-lg border border-brand px-2 text-base outline-none"
                />
                <button type="submit" disabled={busy} className="text-sm font-medium text-brand-dark">
                  Save
                </button>
              </form>
            ) : (
              <>
                <button type="button" onClick={() => setRenaming({ id: c.id, name: c.name })} className="flex-1 text-left text-sm">
                  {c.name}
                  <span className="ml-1 text-xs text-muted">
                    · {data.items.filter((it) => it.category_id === c.id && !it.is_archived).length} items
                  </span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => run(actions.setCategoryArchived(c.id, true), `${c.name} archived`)}
                  aria-label={`Archive ${c.name}`}
                  className="p-1 text-muted"
                >
                  <span className="text-xs underline">Archive</span>
                </button>
              </>
            )}
          </li>
        ))}
      </ul>

      <form
        className="mt-3 flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const err = await run(actions.saveCategory(null, newName), "Category added");
          if (!err) setNewName("");
        }}
      >
        <input
          value={newName}
          maxLength={40}
          onChange={(e) => { setError(null); setNewName(e.target.value); }}
          placeholder="New category, like Merienda"
          className="h-11 flex-1 rounded-xl border border-line px-3 text-base outline-none focus:border-brand"
        />
        <button type="submit" disabled={busy || !newName.trim()} className="rounded-xl bg-brand px-4 font-medium text-white disabled:opacity-50">
          Add
        </button>
      </form>

      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}

      {archived.length > 0 && (
        <div className="mt-4">
          <p className="text-xs text-muted">Archived</p>
          {archived.map((c) => (
            <div key={c.id} className="flex items-center justify-between py-1 text-sm">
              <span className="text-muted">{c.name}</span>
              <button type="button" disabled={busy} onClick={() => run(actions.setCategoryArchived(c.id, false), `${c.name} restored`)} className="font-medium text-brand-dark">
                Restore
              </button>
            </div>
          ))}
        </div>
      )}

      <button type="button" onClick={onClose} className="mt-4 h-11 w-full rounded-xl border border-line font-medium">
        Done
      </button>
    </Sheet>
  );
}
