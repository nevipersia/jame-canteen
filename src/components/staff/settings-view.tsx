"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ChevronRight, LoaderCircle, LogOut, QrCode, Upload } from "lucide-react";
import { setCanteenOpen } from "@/app/admin/(staff)/actions";
import { savePickupMessage, saveWallet } from "@/app/admin/(staff)/settings/actions";
import { signOut } from "@/app/admin/actions";
import { StaffHeader } from "@/components/staff/staff-nav";
import { ConfirmSheet } from "@/components/ui/sheet";
import type { AdminSettings, WalletSettings } from "@/lib/staff-settings";
import { createClient } from "@/lib/supabase/client";

type Method = "gcash" | "maribank";
const LABEL: Record<Method, string> = { gcash: "GCash", maribank: "MariBank" };

export function SettingsView({ initial, staffEmail }: { initial: AdminSettings; staffEmail: string | null }) {
  const [settings, setSettings] = useState(initial);
  const [pickup, setPickup] = useState(initial.pickupMessage);
  const [pickupState, setPickupState] = useState<"idle" | "saving" | "saved" | string>("idle");
  const [confirmClose, setConfirmClose] = useState(false);
  const [openBusy, setOpenBusy] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);

  async function setOpen(next: boolean) {
    setOpenBusy(true);
    setOpenError(null);
    const res = await setCanteenOpen(next);
    setOpenBusy(false);
    if (res.ok) {
      setSettings((s) => ({ ...s, isOpen: res.data }));
      setConfirmClose(false);
    } else setOpenError(res.error);
  }

  async function savePickup() {
    setPickupState("saving");
    const res = await savePickupMessage(pickup);
    if (res.ok) {
      setSettings(res.data);
      setPickupState("saved");
    } else setPickupState(res.error);
  }

  return (
    <div className="flex flex-1 flex-col pb-6">
      <StaffHeader title="Settings" />

      <Section title="Canteen">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-medium">{settings.isOpen ? "Open for orders" : "Closed"}</p>
            <p className="text-xs text-muted">
              {settings.isOpen ? "Guests can place orders." : "Guests can see the menu but can't order."}
            </p>
          </div>
          <Switch
            checked={settings.isOpen}
            disabled={openBusy}
            label="Open for orders"
            onChange={(v) => (v ? void setOpen(true) : setConfirmClose(true))}
          />
        </div>
        {openError && <p className="mt-2 text-sm text-danger">{openError}</p>}

        <label className="mt-4 block text-xs text-muted" htmlFor="pickup">
          Pickup instructions (shown on the order page)
        </label>
        <textarea
          id="pickup"
          rows={2}
          maxLength={160}
          value={pickup}
          onChange={(e) => {
            setPickup(e.target.value);
            setPickupState("idle");
          }}
          placeholder="Collect at the counter when your number is called."
          className="mt-1 w-full resize-none rounded-lg border border-line px-3 py-2 text-base outline-none focus:border-brand"
        />
        <div className="mt-1 flex items-center justify-end gap-3">
          <span className="text-xs">
            {pickupState === "saved" ? (
              <span className="text-ok">Saved</span>
            ) : pickupState !== "idle" && pickupState !== "saving" ? (
              <span className="text-danger">{pickupState}</span>
            ) : null}
          </span>
          <button
            type="button"
            onClick={savePickup}
            disabled={pickupState === "saving" || pickup === settings.pickupMessage}
            className="rounded-lg bg-brand px-4 py-1.5 text-sm font-medium text-white disabled:opacity-40"
          >
            {pickupState === "saving" ? "Saving…" : "Save"}
          </button>
        </div>
      </Section>

      <Section title="Payments">
        <p className="-mt-1 mb-3 text-xs text-muted">
          Guests see the QR code and the exact amount at checkout. Cash at the counter is always on.
        </p>
        <div className="flex flex-col gap-3">
          {(["gcash", "maribank"] as const).map((m) => (
            <WalletCard key={m} method={m} wallet={settings[m]} onSaved={setSettings} />
          ))}
        </div>
      </Section>

      <Section title="Tables">
        <Link href="/admin/settings/tables" className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-3">
            <QrCode className="size-5 text-brand-dark" aria-hidden />
            <span>
              <span className="block font-medium">Tables, QR codes and NFC links</span>
              <span className="text-xs text-muted">Add tables, print QR stickers, copy NFC links</span>
            </span>
          </span>
          <ChevronRight className="size-5 text-muted" aria-hidden />
        </Link>
      </Section>

      <Section title="Account">
        <div className="flex items-center justify-between gap-3">
          <span className="truncate text-sm text-ink-soft">{staffEmail}</span>
          <form action={signOut}>
            <button type="submit" className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-sm">
              <LogOut className="size-4" aria-hidden /> Sign out
            </button>
          </form>
        </div>
      </Section>

      {confirmClose && (
        <ConfirmSheet
          title="Close the canteen?"
          body="Guests can still see the menu but can't place new orders. Orders already placed stay on the board."
          confirmLabel="Close ordering"
          cancelLabel="Stay open"
          danger
          busy={openBusy}
          error={openError}
          onConfirm={() => setOpen(false)}
          onCancel={() => setConfirmClose(false)}
        />
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mx-3 mt-3 rounded-xl border border-line bg-white px-4 py-3">
      <h2 className="mb-2 text-xs font-medium tracking-wide text-muted uppercase">{title}</h2>
      {children}
    </section>
  );
}

function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60 ${checked ? "bg-ok" : "bg-line"}`}
    >
      <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition-all ${checked ? "right-0.5" : "left-0.5"}`} />
    </button>
  );
}

function WalletCard({
  method,
  wallet,
  onSaved,
}: {
  method: Method;
  wallet: WalletSettings;
  onSaved: (s: AdminSettings) => void;
}) {
  const [enabled, setEnabled] = useState(wallet.enabled);
  const [qrPath, setQrPath] = useState(wallet.qrPath);
  const [preview, setPreview] = useState(wallet.qrUrl);
  const [accountName, setAccountName] = useState(wallet.accountName);
  const [numberHint, setNumberHint] = useState(wallet.numberHint);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);
  const unsaved = useRef<string | null>(null);

  const dirty =
    enabled !== wallet.enabled ||
    qrPath !== wallet.qrPath ||
    accountName !== wallet.accountName ||
    numberHint !== wallet.numberHint;
  const isTest = !!qrPath?.startsWith("test-");

  async function upload(file: File) {
    setMessage(null);
    const ext = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }[file.type];
    if (!ext) return setMessage({ ok: false, text: "Use a PNG, JPG or WebP image of the QR code." });
    if (file.size > 2 * 1024 * 1024) return setMessage({ ok: false, text: "Keep the QR image under 2 MB (a screenshot works)." });
    setUploading(true);
    const supabase = createClient();
    const path = `${method}-${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from("payment-qr").upload(path, file, { contentType: file.type });
    setUploading(false);
    if (error) return setMessage({ ok: false, text: "Upload failed. Try again." });
    if (unsaved.current) void supabase.storage.from("payment-qr").remove([unsaved.current]);
    unsaved.current = path;
    setQrPath(path);
    setPreview(URL.createObjectURL(file));
  }

  async function save() {
    setSaving(true);
    setMessage(null);
    const res = await saveWallet(method, { enabled, qrPath, accountName, numberHint });
    setSaving(false);
    setConfirmOff(false);
    if (!res.ok) return setMessage({ ok: false, text: res.error });
    unsaved.current = null;
    onSaved(res.data);
    setMessage({ ok: true, text: "Saved" });
  }

  const field = "mt-1 h-10 w-full rounded-lg border border-line px-3 text-base outline-none focus:border-brand";

  return (
    <div className="rounded-xl border border-line p-3">
      <div className="flex items-center justify-between">
        <span className="font-medium">{LABEL[method]}</span>
        <Switch
          checked={enabled}
          label={`Accept ${LABEL[method]}`}
          onChange={(v) => {
            setEnabled(v);
            setMessage(null);
          }}
        />
      </div>
      <div className="mt-3 flex gap-3">
        <input
          type="file"
          id={`qr-${method}`}
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void upload(f);
          }}
        />
        <label
          htmlFor={`qr-${method}`}
          className="flex size-24 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-lg border border-dashed border-brand/60 bg-cream text-xs text-brand-dark"
        >
          {uploading ? (
            <LoaderCircle className="size-5 animate-spin" aria-hidden />
          ) : preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- QR preview
            <img src={preview} alt={`${LABEL[method]} QR code`} className="size-full object-contain" />
          ) : (
            <>
              <Upload className="size-5" aria-hidden /> Upload QR
            </>
          )}
        </label>
        <div className="flex-1">
          <label className="block text-xs text-muted">
            Account name
            <input value={accountName} maxLength={60} onChange={(e) => setAccountName(e.target.value)} placeholder="J'ame Canteen" className={field} />
          </label>
          <label className="mt-2 block text-xs text-muted">
            Number hint (optional)
            <input value={numberHint} maxLength={40} onChange={(e) => setNumberHint(e.target.value)} placeholder="0917 ••• 4521" className={field} />
          </label>
        </div>
      </div>
      {preview && (
        <label htmlFor={`qr-${method}`} className="mt-1 inline-block cursor-pointer text-xs text-brand-dark underline">
          Replace QR image
        </label>
      )}
      {isTest && (
        <p className="mt-2 rounded-lg bg-warn-tint px-2.5 py-1.5 text-xs text-warn">
          This is the TEST QR placeholder. Upload the real {LABEL[method]} QR before going live.
        </p>
      )}
      <div className="mt-2 flex items-center justify-end gap-3">
        {message && <span className={`text-xs ${message.ok ? "text-ok" : "text-danger"}`}>{message.text}</span>}
        <button
          type="button"
          disabled={!dirty || saving || uploading}
          onClick={() => (wallet.enabled && !enabled ? setConfirmOff(true) : void save())}
          className="rounded-lg bg-brand px-4 py-1.5 text-sm font-medium text-white disabled:opacity-40"
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>

      {confirmOff && (
        <ConfirmSheet
          title={`Turn off ${LABEL[method]}?`}
          body={`Guests won't see ${LABEL[method]} at checkout until you turn it back on. Cash and other options stay available.`}
          confirmLabel={`Turn off ${LABEL[method]}`}
          cancelLabel="Keep it on"
          danger
          busy={saving}
          onConfirm={save}
          onCancel={() => setConfirmOff(false)}
        />
      )}
    </div>
  );
}
