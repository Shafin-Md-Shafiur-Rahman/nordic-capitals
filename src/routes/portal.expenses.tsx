import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { FileText, Trash2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { FileInput } from "@/components/FileInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { formatDate, formatMoney, parseAmount, today, unwrap } from "@/lib/admin";
import {
  claimStatusLabels,
  EXPENSE_RECEIPTS_BUCKET,
  MAX_RECEIPT_BYTES,
  receiptExtension,
} from "@/lib/claims";
import { usePortalSubject } from "@/lib/portal-subject";

export const Route = createFileRoute("/portal/expenses")({
  component: PortalExpenses,
});

const statusClass = {
  pending: "bg-amber-100 text-amber-900",
  paid: "bg-emerald-100 text-emerald-800",
  rejected: "bg-secondary text-muted-foreground",
} as const;

function useMyClaims(playerId: string | null) {
  return useQuery({
    queryKey: ["portal", "claims", playerId],
    queryFn: async () => {
      // Only this player's claims (an admin can read everyone's).
      const [claims, categories] = await Promise.all([
        supabase
          .from("expense_claims")
          .select("*, expense_categories(name)")
          .eq("player_id", playerId ?? "00000000-0000-0000-0000-000000000000")
          .order("created_at", { ascending: false }),
        supabase.from("expense_categories").select("id, name").order("name"),
      ]);
      return { claims: unwrap(claims), categories: unwrap(categories), playerId };
    },
  });
}

async function openReceipt(path: string) {
  const tab = window.open("", "_blank");
  const { data, error } = await supabase.storage
    .from(EXPENSE_RECEIPTS_BUCKET)
    .createSignedUrl(path, 300);
  if (error || !data) {
    tab?.close();
    return toast.error("Couldn't open the receipt.");
  }
  if (tab) tab.location.href = data.signedUrl;
  else window.location.href = data.signedUrl;
}

export function PortalExpenses() {
  const subject = usePortalSubject();
  const { data, isPending, error } = useMyClaims(subject.playerId);

  if (!subject.can("submit_expenses"))
    return <p className="text-muted-foreground">Expense claims are switched off for players.</p>;
  if (isPending) return <p className="text-muted-foreground">Loading…</p>;
  if (error) return <p role="alert">Couldn't load your expenses: {error.message}</p>;
  if (!data.playerId) return <p>Your account isn't linked to a player yet. Contact the club.</p>;

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      {subject.readOnly ? (
        <p className="text-sm text-muted-foreground">
          Preview: the claim form isn't shown here. The player submits claims from their own page.
        </p>
      ) : (
        <ClaimForm
          userId={subject.userId ?? ""}
          playerId={data.playerId}
          categories={data.categories}
        />
      )}
      <section aria-labelledby="claims-title">
        <h2 id="claims-title" className="text-2xl text-navy">
          My claims
        </h2>
        {data.claims.length === 0 ? (
          <p className="mt-4 text-muted-foreground">You haven't submitted any expenses yet.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {data.claims.map((claim) => (
              <ClaimRow key={claim.id} claim={claim} readOnly={subject.readOnly} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

type Claim = NonNullable<ReturnType<typeof useMyClaims>["data"]>["claims"][number];

function ClaimRow({ claim, readOnly }: { claim: Claim; readOnly: boolean }) {
  const queryClient = useQueryClient();

  async function remove() {
    if (!window.confirm(`Withdraw "${claim.title}"?`)) return;
    const { error } = await supabase.from("expense_claims").delete().eq("id", claim.id);
    if (error) return toast.error("Couldn't withdraw it. It may already have been handled.");
    await supabase.storage.from(EXPENSE_RECEIPTS_BUCKET).remove([claim.receipt_path]);
    await queryClient.invalidateQueries({ queryKey: ["portal"] });
    toast.success("Claim withdrawn");
  }

  return (
    <li className="rounded-xl border border-border bg-card shadow-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-navy">{claim.title}</p>
          <p className="text-sm text-muted-foreground">
            {claim.expense_categories?.name} · spent {formatDate(claim.spent_on)}
          </p>
        </div>
        <div className="text-right">
          <p className="font-semibold tabular-nums">{formatMoney(claim.amount)}</p>
          <span
            className={`rounded px-2 py-0.5 text-xs font-semibold ${statusClass[claim.status]}`}
          >
            {claimStatusLabels[claim.status]}
            {claim.status === "paid" && claim.paid_on && ` ${formatDate(claim.paid_on)}`}
          </span>
        </div>
      </div>
      {claim.status === "rejected" && claim.admin_note && (
        <p className="mt-2 text-sm">Reason: {claim.admin_note}</p>
      )}
      <div className="mt-2 flex flex-wrap gap-1">
        <Button size="sm" variant="ghost" onClick={() => void openReceipt(claim.receipt_path)}>
          <FileText aria-hidden /> My receipt
        </Button>
        {claim.payment_receipt_path && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void openReceipt(claim.payment_receipt_path!)}
          >
            <FileText aria-hidden /> Payment receipt
          </Button>
        )}
        {claim.status === "pending" && !readOnly && (
          <Button size="sm" variant="ghost" className="text-destructive" onClick={remove}>
            <Trash2 aria-hidden /> Withdraw
          </Button>
        )}
      </div>
    </li>
  );
}

function ClaimForm({
  userId,
  playerId,
  categories,
}: {
  userId: string;
  playerId: string;
  categories: { id: string; name: string }[];
}) {
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(null);

    const title = String(form.get("title") ?? "").trim();
    const categoryId = String(form.get("category_id") ?? "");
    const amount = parseAmount(String(form.get("amount") ?? ""));
    const spentOn = String(form.get("spent_on") ?? "");
    const receipt = form.get("receipt");

    if (!title) return setError("Say what you paid for.");
    if (!categoryId) return setError("Choose a category.");
    if (!amount) return setError("Enter the amount, e.g. 24,90.");
    if (!spentOn || spentOn > today())
      return setError("Enter the date you paid (not in the future).");
    if (!(receipt instanceof File) || receipt.size === 0) return setError("Attach the receipt.");
    const ext = receiptExtension(receipt.type);
    if (!ext) return setError("The receipt must be a PDF or a PNG, JPG or WebP image.");
    if (receipt.size > MAX_RECEIPT_BYTES) return setError("The receipt is bigger than 5 MB.");

    setPending(true);
    try {
      const path = `claims/${userId}/${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from(EXPENSE_RECEIPTS_BUCKET)
        .upload(path, receipt, { contentType: receipt.type });
      if (uploadError) throw new Error("The receipt couldn't be uploaded. Try again.");

      const { error: insertError } = await supabase.from("expense_claims").insert({
        player_id: playerId,
        title,
        category_id: categoryId,
        amount,
        spent_on: spentOn,
        receipt_path: path,
      });
      if (insertError) {
        await supabase.storage.from(EXPENSE_RECEIPTS_BUCKET).remove([path]);
        throw new Error("Your claim couldn't be sent. Try again.");
      }
      formRef.current?.reset();
      await queryClient.invalidateQueries({ queryKey: ["portal"] });
      toast.success("Expense sent to the club");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby="new-claim-title">
      <h2 id="new-claim-title" className="text-2xl text-navy">
        Add an expense
      </h2>
      <p className="mt-1 text-muted-foreground">
        Paid for something for the club? Send the receipt and an admin will pay you back.
      </p>
      <form
        ref={formRef}
        className="mt-5 space-y-4 rounded-xl border border-border bg-card shadow-card p-5"
        onSubmit={handleSubmit}
        noValidate
      >
        <div className="space-y-2">
          <Label htmlFor="claim-title">What did you pay for?</Label>
          <Input
            id="claim-title"
            name="title"
            required
            maxLength={150}
            placeholder="e.g. New cricket balls"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="claim-category">Category</Label>
          <select
            id="claim-category"
            name="category_id"
            required
            defaultValue=""
            className="field-control h-10"
          >
            <option value="" disabled>
              Choose…
            </option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="claim-amount">Amount (€)</Label>
            <Input
              id="claim-amount"
              name="amount"
              inputMode="decimal"
              required
              placeholder="24,90"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="claim-date">Date paid</Label>
            <Input
              id="claim-date"
              name="spent_on"
              type="date"
              required
              max={today()}
              defaultValue={today()}
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="claim-receipt">Receipt</Label>
          <FileInput
            id="claim-receipt"
            name="receipt"
            required
            accept="application/pdf,image/png,image/jpeg,image/webp"
            hint="A photo or PDF of the receipt"
          />
          <p className="text-sm text-muted-foreground">A photo or PDF, max 5 MB.</p>
        </div>
        {error && (
          <p role="alert" className="rounded-md border border-destructive p-3 text-sm">
            {error}
          </p>
        )}
        <Button type="submit" disabled={pending}>
          {pending ? "Sending…" : "Send expense"}
        </Button>
      </form>
    </section>
  );
}
