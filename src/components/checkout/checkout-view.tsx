"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Armchair,
  Banknote,
  Check,
  Copy,
  Download,
  ImageUp,
  LoaderCircle,
  ShoppingBag,
} from "lucide-react";
import { createReceiptUpload, placeOrder } from "@/app/(shop)/checkout/actions";
import { useCart } from "@/components/cart/cart-provider";
import { Sheet } from "@/components/ui/sheet";
import { peso, pesoExact } from "@/lib/format";
import type { Menu } from "@/lib/menu";
import { MAX_RECEIPT_BYTES, RECEIPT_TYPES } from "@/lib/receipts";
import type { CheckoutSettings, WalletOption } from "@/lib/settings";
import { createClient } from "@/lib/supabase/client";

type Method = "cash" | WalletOption["method"];
type Receipt =
  | { status: "idle" }
  | { status: "uploading"; fileName: string; previewUrl: string }
  | { status: "done"; fileName: string; previewUrl: string; path: string }
  | { status: "error"; error: string };

const NAME_KEY = "jame-name";
const ORDERS_KEY = "jame-orders";

export function CheckoutView({ menu, settings }: { menu: Menu; settings: CheckoutSettings }) {
  const cart = useCart();
  const router = useRouter();
  const { ready, syncWithMenu } = cart;

  const [step, setStep] = useState<"details" | "pay">("details");
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [usePickup, setUsePickup] = useState(false);
  const [method, setMethod] = useState<Method>("cash");
  const [receipt, setReceipt] = useState<Receipt>({ status: "idle" });
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [placed, setPlaced] = useState(false);
  const [submitError, setSubmitError] = useState<{ code: string; message: string } | null>(null);

  useEffect(() => {
    if (ready) syncWithMenu(menu);
  }, [ready, menu, syncWithMenu]);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- prefill from this phone's last order
      setName(localStorage.getItem(NAME_KEY) ?? "");
    } catch {}
  }, []);

  const wallet = settings.wallets.find((w) => w.method === method) ?? null;
  const table = usePickup ? null : cart.table;

  if (!ready) return <div className="flex-1" aria-busy="true" />;

  if (placed) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
        <LoaderCircle className="size-8 animate-spin text-brand" aria-hidden />
        <p className="text-sm text-muted">Opening your order…</p>
      </div>
    );
  }

  if (cart.lines.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
        <p className="font-medium">Your cart is empty</p>
        <Link href={cart.menuHref} className="rounded-xl bg-brand px-5 py-3 font-medium text-white">
          Browse the menu
        </Link>
      </div>
    );
  }

  if (!settings.isOpen) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
        <p className="font-medium">We&apos;re closed right now</p>
        <p className="text-sm text-muted">Your cart is saved. You can order once we open again.</p>
        <Link href={cart.menuHref} className="rounded-xl border border-line bg-white px-5 py-3 font-medium">
          Back to menu
        </Link>
      </div>
    );
  }

  function validateName() {
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError("Enter your name so we can call you.");
      return false;
    }
    if (trimmed.length > 40) {
      setNameError("Use 40 characters or fewer.");
      return false;
    }
    return true;
  }

  function chooseMethod(m: Method) {
    if (m !== method) {
      setMethod(m);
      setReceipt({ status: "idle" }); // a receipt belongs to one wallet
      setReceiptError(null);
    }
  }

  function continueFromDetails() {
    if (!validateName()) return;
    if (method === "cash") {
      setSubmitError(null);
      setConfirmOpen(true);
    } else {
      setStep("pay");
      window.scrollTo({ top: 0 });
    }
  }

  function continueFromPay() {
    if (receipt.status !== "done") {
      setReceiptError(
        receipt.status === "uploading"
          ? "Wait for your receipt to finish uploading."
          : "Upload your payment receipt first.",
      );
      return;
    }
    setSubmitError(null);
    setConfirmOpen(true);
  }

  async function onReceiptPicked(file: File) {
    setReceiptError(null);
    const type = file.type || (/\.(heic|heif)$/i.test(file.name) ? "image/heic" : "");
    if (!RECEIPT_TYPES[type]) {
      setReceipt({ status: "error", error: "Choose a photo or screenshot (JPG, PNG, WebP or HEIC)." });
      return;
    }
    if (file.size > MAX_RECEIPT_BYTES) {
      setReceipt({ status: "error", error: "That image is too big. Use a screenshot under 5 MB." });
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setReceipt({ status: "uploading", fileName: file.name, previewUrl });
    const ticket = await createReceiptUpload({ contentType: type, size: file.size });
    if (!ticket.ok) {
      setReceipt({ status: "error", error: ticket.error });
      return;
    }
    const { error } = await createClient()
      .storage.from("receipts")
      .uploadToSignedUrl(ticket.data.path, ticket.data.token, file, { contentType: type });
    if (error) {
      setReceipt({ status: "error", error: "The upload didn't go through. Check your connection and try again." });
      return;
    }
    setReceipt({ status: "done", fileName: file.name, previewUrl, path: ticket.data.path });
  }

  async function submit() {
    setSubmitting(true);
    setSubmitError(null);
    const result = await placeOrder({
      customerName: name.trim(),
      tableToken: table?.token ?? null,
      paymentMethod: method,
      receiptPath: receipt.status === "done" ? receipt.path : null,
      expectedTotalCents: cart.totalCents,
      items: cart.lines.map((l) => ({ menuItemId: l.menuItemId, quantity: l.quantity, note: l.note })),
    });
    setSubmitting(false);

    if (!result.ok) {
      setSubmitError({ code: result.code, message: result.error });
      if (result.code === "RECEIPT_USED" || result.code === "RECEIPT_REQUIRED") {
        setReceipt({ status: "idle" });
      }
      return;
    }

    try {
      localStorage.setItem(NAME_KEY, name.trim());
      const past = JSON.parse(localStorage.getItem(ORDERS_KEY) ?? "[]") as unknown[];
      const entry = { publicId: result.publicId, orderNumber: result.orderNumber, at: Date.now() };
      localStorage.setItem(ORDERS_KEY, JSON.stringify([entry, ...past].slice(0, 10)));
    } catch {}
    setPlaced(true);
    setConfirmOpen(false);
    cart.clear();
    router.replace(`/order/${result.publicId}`);
  }

  const paymentLabel =
    method === "cash" ? "Cash at the counter" : `${wallet?.label} · receipt attached`;

  return (
    <div className="flex flex-1 flex-col pb-28">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-white px-4 py-3">
        {step === "details" ? (
          <Link href="/cart" aria-label="Back to cart" className="-m-1 p-1">
            <ArrowLeft className="size-5" aria-hidden />
          </Link>
        ) : (
          <button type="button" onClick={() => setStep("details")} aria-label="Back to details" className="-m-1 p-1">
            <ArrowLeft className="size-5" aria-hidden />
          </button>
        )}
        <h1 className="flex-1 font-medium">
          {step === "details" ? "Checkout" : `Pay with ${wallet?.label}`}
        </h1>
      </header>

      {cart.notice && (
        <p role="status" className="mx-4 mt-3 rounded-xl bg-warn-tint px-3 py-2 text-sm text-warn">
          {cart.notice}
        </p>
      )}

      {step === "details" ? (
        <div className="flex flex-col gap-5 px-4 pt-4">
          <section>
            <h2 className="mb-1.5 text-xs text-muted">Your order</h2>
            <div className="rounded-xl border border-line bg-white px-3 py-2.5 text-sm">
              {cart.lines.map((l) => (
                <div key={l.menuItemId} className="flex justify-between gap-3 py-0.5">
                  <span>
                    {l.quantity} × {l.name}
                    {l.note && <span className="block text-xs text-muted">“{l.note}”</span>}
                  </span>
                  <span className="tabular-nums">{peso(l.priceCents * l.quantity)}</span>
                </div>
              ))}
              <div className="mt-2 flex justify-between border-t border-dashed border-line pt-2 font-medium">
                <span>Total</span>
                <span className="tabular-nums">{peso(cart.totalCents)}</span>
              </div>
            </div>
          </section>

          <section>
            <label htmlFor="name" className="mb-1.5 block text-xs text-muted">
              Your name
            </label>
            <input
              id="name"
              value={name}
              maxLength={40}
              autoComplete="given-name"
              onChange={(e) => {
                setName(e.target.value);
                setNameError(null);
              }}
              placeholder="Maria"
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? "name-error" : undefined}
              className="h-11 w-full rounded-xl border border-line bg-white px-3 text-base outline-none focus:border-brand aria-invalid:border-danger"
            />
            {nameError && (
              <p id="name-error" className="mt-1 text-sm text-danger">
                {nameError}
              </p>
            )}
          </section>

          <section>
            <h2 className="mb-1.5 text-xs text-muted">Order type</h2>
            {cart.table ? (
              <div className="flex rounded-xl bg-sand/70 p-1 text-sm" role="radiogroup" aria-label="Order type">
                <button
                  type="button"
                  role="radio"
                  aria-checked={!usePickup}
                  onClick={() => setUsePickup(false)}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 ${!usePickup ? "bg-white font-medium" : "text-muted"}`}
                >
                  <Armchair className="size-4" aria-hidden /> {cart.table.label}
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={usePickup}
                  onClick={() => setUsePickup(true)}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 ${usePickup ? "bg-white font-medium" : "text-muted"}`}
                >
                  <ShoppingBag className="size-4" aria-hidden /> Pickup
                </button>
              </div>
            ) : (
              <div className="rounded-xl border border-line bg-white px-3 py-2.5 text-sm">
                <p className="flex items-center gap-1.5 font-medium">
                  <ShoppingBag className="size-4" aria-hidden /> Pickup at the counter
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  Eating here? Tap the tag or scan the code on your table to order to it.
                </p>
              </div>
            )}
          </section>

          <section>
            <h2 className="mb-1.5 text-xs text-muted">Payment</h2>
            <div className="flex flex-col gap-2" role="radiogroup" aria-label="Payment method">
              <MethodOption
                selected={method === "cash"}
                onSelect={() => chooseMethod("cash")}
                icon={<Banknote className="size-5 text-ok" aria-hidden />}
                label="Cash at the counter"
              />
              {settings.wallets.map((w) => (
                <MethodOption
                  key={w.method}
                  selected={method === w.method}
                  onSelect={() => chooseMethod(w.method)}
                  icon={<WalletBadge method={w.method} />}
                  label={w.label}
                />
              ))}
            </div>
          </section>
        </div>
      ) : (
        wallet && (
          <PayStep
            wallet={wallet}
            totalCents={cart.totalCents}
            receipt={receipt}
            receiptError={receiptError}
            onPick={onReceiptPicked}
          />
        )
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md bg-cream/95 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={step === "details" ? continueFromDetails : continueFromPay}
          className="flex h-13 w-full items-center justify-between rounded-2xl bg-brand px-4 font-medium text-white active:bg-brand-dark"
        >
          <span>
            {step === "details" && method !== "cash" ? "Continue to payment" : "Review order"}
          </span>
          <span className="tabular-nums">{peso(cart.totalCents)}</span>
        </button>
      </div>

      {confirmOpen && (
        <Sheet title="Confirm your order" onClose={() => setConfirmOpen(false)} busy={submitting}>
          <div className="mt-3 rounded-xl bg-cream px-3 py-2.5 text-sm">
            {cart.lines.map((l) => (
              <div key={l.menuItemId} className="flex justify-between gap-3 py-0.5">
                <span>
                  {l.quantity} × {l.name}
                </span>
                <span className="tabular-nums">{peso(l.priceCents * l.quantity)}</span>
              </div>
            ))}
            <div className="mt-1.5 flex justify-between border-t border-dashed border-line pt-1.5 font-medium">
              <span>Total</span>
              <span className="tabular-nums">{peso(cart.totalCents)}</span>
            </div>
          </div>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted">Name</dt>
            <dd>{name.trim()}</dd>
            <dt className="text-muted">For</dt>
            <dd>{table ? table.label : "Pickup at the counter"}</dd>
            <dt className="text-muted">Payment</dt>
            <dd>{paymentLabel}</dd>
          </dl>
          <p className="mt-3 text-xs text-muted">
            You can cancel while your order is still new, before the kitchen accepts it.
          </p>

          {submitError && (
            <div role="alert" className="mt-3 rounded-xl bg-danger-tint px-3 py-2 text-sm text-danger">
              <p>{submitError.message}</p>
              {["SOLD_OUT", "PRICE_CHANGED", "UNKNOWN_ITEM"].includes(submitError.code) && (
                <Link href="/cart" onClick={() => router.refresh()} className="mt-1 inline-block font-medium underline">
                  Back to cart
                </Link>
              )}
            </div>
          )}

          <div className="mt-4 flex gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setConfirmOpen(false)}
              className="h-12 flex-1 rounded-xl border border-line font-medium disabled:opacity-50"
            >
              Edit
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={submit}
              className="flex h-12 flex-[1.6] items-center justify-center gap-2 rounded-xl bg-brand font-medium text-white active:bg-brand-dark disabled:opacity-80"
            >
              {submitting && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
              {submitting ? "Placing order…" : "Place order"}
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

function MethodOption({
  selected,
  onSelect,
  icon,
  label,
}: {
  selected: boolean;
  onSelect: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex items-center gap-3 rounded-xl border bg-white px-3 py-3 text-left text-sm ${
        selected ? "border-brand bg-brand-tint ring-1 ring-brand" : "border-line"
      }`}
    >
      <span
        className={`size-4 shrink-0 rounded-full border-2 ${selected ? "border-[5px] border-brand" : "border-line"}`}
        aria-hidden
      />
      {icon}
      <span className="font-medium">{label}</span>
    </button>
  );
}

function WalletBadge({ method }: { method: WalletOption["method"] }) {
  return method === "gcash" ? (
    <span className="flex size-5 items-center justify-center rounded bg-[#0b5ed7] text-[11px] font-semibold text-white" aria-hidden>
      G
    </span>
  ) : (
    <span className="flex size-5 items-center justify-center rounded bg-[#f26b1d] text-[11px] font-semibold text-white" aria-hidden>
      M
    </span>
  );
}

function PayStep({
  wallet,
  totalCents,
  receipt,
  receiptError,
  onPick,
}: {
  wallet: WalletOption;
  totalCents: number;
  receipt: Receipt;
  receiptError: string | null;
  onPick: (file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const amount = (totalCents / 100).toFixed(2);

  async function copyAmount() {
    try {
      await navigator.clipboard.writeText(amount);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }

  async function saveQr() {
    setSaving(true);
    try {
      const blob = await fetch(wallet.qrUrl).then((r) => r.blob());
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `jame-${wallet.method}-qr.${blob.type.split("/")[1] || "png"}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      window.open(wallet.qrUrl, "_blank");
    }
    setSaving(false);
  }

  return (
    <div className="flex flex-col gap-4 px-4 pt-4">
      <div className="rounded-2xl border-[1.5px] border-brand bg-brand-tint px-4 py-3 text-center">
        <p className="text-sm text-brand-dark">Send exactly</p>
        <button
          type="button"
          onClick={copyAmount}
          className="mx-auto flex items-center gap-2 text-3xl font-semibold text-brand-dark tabular-nums"
          aria-label={`Copy amount ${amount}`}
        >
          {pesoExact(totalCents)}
          {copied ? <Check className="size-5" aria-hidden /> : <Copy className="size-5" aria-hidden />}
        </button>
        <p className="text-xs text-brand-dark/80">{copied ? "Amount copied" : "Tap to copy the amount"}</p>
      </div>

      <div className="flex flex-col items-center">
        <div className="rounded-2xl border border-line bg-white p-3">
          <Image src={wallet.qrUrl} alt={`${wallet.label} QR code for J'ame`} width={200} height={200} className="size-50 object-contain" unoptimized />
        </div>
        {(wallet.accountName || wallet.numberHint) && (
          <p className="mt-1.5 text-xs text-muted">
            {[wallet.accountName, wallet.numberHint].filter(Boolean).join(" · ")}
          </p>
        )}
        <button
          type="button"
          onClick={saveQr}
          disabled={saving}
          className="mt-2 flex items-center gap-1.5 rounded-lg border border-brand px-3 py-1.5 text-sm text-brand-dark"
        >
          <Download className="size-4" aria-hidden /> {saving ? "Saving…" : "Save QR"}
        </button>
      </div>

      <ol className="list-decimal space-y-0.5 rounded-xl bg-white px-4 py-3 pl-8 text-sm text-ink-soft">
        <li>Save the QR, or screenshot this screen.</li>
        <li>Open {wallet.label}, scan the QR from your photos, and send {pesoExact(totalCents)}.</li>
        <li>Screenshot the receipt and upload it below.</li>
      </ol>

      <section>
        <h2 className="mb-1.5 text-xs text-muted">
          Upload your receipt <span className="text-danger">(required)</span>
        </h2>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="sr-only"
          id="receipt"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) onPick(file);
          }}
        />
        {receipt.status === "uploading" || receipt.status === "done" ? (
          <div
            className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${
              receipt.status === "done" ? "border-ok/40 bg-ok-tint" : "border-line bg-white"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
            <img src={receipt.previewUrl} alt="" className="h-14 w-10 rounded object-cover" />
            <div className="min-w-0 flex-1 text-sm">
              <p className="truncate">{receipt.fileName}</p>
              {receipt.status === "done" ? (
                <p className="flex items-center gap-1 text-ok">
                  <Check className="size-4" aria-hidden /> Uploaded
                </p>
              ) : (
                <p className="flex items-center gap-1 text-muted">
                  <LoaderCircle className="size-4 animate-spin" aria-hidden /> Uploading…
                </p>
              )}
            </div>
            {receipt.status === "done" && (
              <label htmlFor="receipt" className="cursor-pointer text-sm text-ink-soft underline">
                Change
              </label>
            )}
          </div>
        ) : (
          <label
            htmlFor="receipt"
            className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border-[1.5px] border-dashed border-brand/60 bg-white px-4 py-5 text-center text-sm text-brand-dark"
          >
            <ImageUp className="size-6" aria-hidden />
            <span className="font-medium">Upload receipt screenshot</span>
            <span className="text-xs text-muted">JPG, PNG or HEIC, up to 5 MB</span>
          </label>
        )}
        {(receipt.status === "error" || receiptError) && (
          <p role="alert" className="mt-1.5 text-sm text-danger">
            {receipt.status === "error" ? receipt.error : receiptError}
          </p>
        )}
      </section>
    </div>
  );
}
