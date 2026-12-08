import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, FileText, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import {
  Badge,
  DataTable,
  Empty,
  Field,
  FormDialog,
  LoadError,
  Loading,
  ModuleOnly,
  PageHeader,
  SectionTitle,
  td,
  tdNum,
  th,
} from "@/components/admin/ui";
import { FileField } from "@/components/FileInput";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { describeError, formatDate, formatMoney, today, unwrap } from "@/lib/admin";
import {
  claimStatusLabels as statusLabel,
  EXPENSE_RECEIPTS_BUCKET,
  MAX_RECEIPT_BYTES,
  receiptExtension,
} from "@/lib/claims";

export const Route = createFileRoute("/admin/claims")({
  component: () => (
    <ModuleOnly module="expense_claims">
      <ClaimsPage />
    </ModuleOnly>
  ),
});

function useClaims() {
  return useQuery({
    queryKey: ["expense-claims"],
    queryFn: async () =>
      unwrap(
        await supabase
          .from("expense_claims")
          .select("*, players(id, first_name, last_name), expense_categories(name)")
          .order("created_at", { ascending: false })
          .limit(200),
      ),
  });
}

type Claim = NonNullable<ReturnType<typeof useClaims>["data"]>[number];

const statusTone = { pending: "warn", paid: "good", rejected: "neutral" } as const;

/** Opens a private receipt in a new tab with a short-lived link. */
async function openReceipt(path: string) {
  // Open the tab first so pop-up blockers allow it.
  const tab = window.open("", "_blank");
  const { data, error } = await supabase.storage
    .from(EXPENSE_RECEIPTS_BUCKET)
    .createSignedUrl(path, 60 * 5);
  if (error || !data) {
    tab?.close();
    toast.error("Couldn't open the receipt.");
    return;
  }
  if (tab) tab.location.href = data.signedUrl;
  else window.location.href = data.signedUrl;
}

function ClaimsPage() {
  const { data, isPending, error } = useClaims();
  const pending = data?.filter((c) => c.status === "pending") ?? [];
  const done = data?.filter((c) => c.status !== "pending") ?? [];

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Expense claims"
        description="Money players spent for the club. Pay the player back, attach the payment receipt and mark it paid — it's then added to the club's expenses automatically."
      />
      <details className="mt-5 rounded-md border border-border bg-card p-4 text-sm">
        <summary className="cursor-pointer font-semibold">How expense claims work</summary>
        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-muted-foreground">
          <li>
            A player pays for something for the club, such as balls or ground rent, with their own
            money.
          </li>
          <li>
            On their player page they submit a claim with what they bought, the amount, the date,
            the expense category and a photo of the receipt.
          </li>
          <li>The claim appears here as pending, and the menu shows how many are waiting.</li>
          <li>
            You check the receipt, pay the player back by bank transfer, then press Mark paid and
            attach the payment receipt. The amount is added to the club&apos;s expenses under that
            category, so the finance report stays right.
          </li>
          <li>
            If something is wrong, reject it with a reason. The player sees the reason on their page
            and can submit a new claim.
          </li>
        </ol>
      </details>
      {isPending ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} />
      ) : (
        <>
          <SectionTitle>
            Waiting to be paid ({pending.length}
            {pending.length > 0 &&
              `, ${formatMoney(pending.reduce((s, c) => s + Number(c.amount), 0))}`}
            )
          </SectionTitle>
          {pending.length === 0 ? (
            <Empty>No claims waiting.</Empty>
          ) : (
            <ClaimTable claims={pending} actions />
          )}
          <SectionTitle>History</SectionTitle>
          {done.length === 0 ? (
            <Empty>No paid or rejected claims yet.</Empty>
          ) : (
            <ClaimTable claims={done} />
          )}
        </>
      )}
    </div>
  );
}

function ClaimTable({ claims, actions }: { claims: Claim[]; actions?: boolean }) {
  return (
    <DataTable caption={actions ? "Claims waiting to be paid" : "Paid and rejected claims"}>
      <thead>
        <tr>
          <th scope="col" className={th}>
            Claim
          </th>
          <th scope="col" className={th}>
            Player
          </th>
          <th scope="col" className={`${th} hidden md:table-cell`}>
            Spent on
          </th>
          <th scope="col" className={`${th} text-right`}>
            Amount
          </th>
          <th scope="col" className={th}>
            Status
          </th>
          <th scope="col" className={th}>
            <span className="sr-only">Actions</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {claims.map((claim) => (
          <tr key={claim.id} className="group">
            <th scope="row" className={`${td} font-semibold`}>
              {claim.title}
              <span className="block text-xs font-normal text-muted-foreground">
                {claim.expense_categories?.name}
                {claim.admin_note && ` · ${claim.admin_note}`}
              </span>
            </th>
            <td className={td}>
              {claim.players && (
                <Link
                  to="/admin/players/$playerId"
                  params={{ playerId: claim.players.id }}
                  className="underline-offset-2 hover:underline"
                >
                  {claim.players.first_name} {claim.players.last_name}
                </Link>
              )}
            </td>
            <td className={`${td} hidden whitespace-nowrap md:table-cell`}>
              {formatDate(claim.spent_on)}
            </td>
            <td className={tdNum}>{formatMoney(claim.amount)}</td>
            <td className={td}>
              <Badge tone={statusTone[claim.status]}>{statusLabel[claim.status]}</Badge>
              {claim.paid_on && (
                <span className="block text-xs text-muted-foreground">
                  {formatDate(claim.paid_on)}
                </span>
              )}
            </td>
            <td className={`${td} text-right`}>
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void openReceipt(claim.receipt_path)}
                >
                  <FileText aria-hidden /> Receipt
                </Button>
                {claim.payment_receipt_path && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void openReceipt(claim.payment_receipt_path!)}
                  >
                    <FileText aria-hidden /> Payment
                  </Button>
                )}
                {actions && (
                  <>
                    <PayButton claim={claim} />
                    <RejectButton claim={claim} />
                  </>
                )}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}

function PayButton({ claim }: { claim: Claim }) {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      title="Mark claim paid"
      description={`${claim.title}, ${formatMoney(claim.amount)} to ${claim.players?.first_name ?? "the player"}. It's added to the club's expenses on the payment date.`}
      submitLabel="Mark paid"
      trigger={
        <Button size="sm">
          <Check aria-hidden /> Pay
        </Button>
      }
      onSubmit={async (form) => {
        const paidOn = String(form.get("paid_on") ?? "");
        if (!paidOn) return "Enter the payment date.";
        const file = form.get("payment_receipt");
        let receiptPath: string | null = null;
        if (file instanceof File && file.size > 0) {
          const ext = receiptExtension(file.type);
          if (!ext) return "The payment receipt must be a PDF, PNG, JPG or WebP file.";
          if (file.size > MAX_RECEIPT_BYTES) return "The payment receipt is bigger than 5 MB.";
          receiptPath = `payments/${claim.id}-${Date.now()}.${ext}`;
          const { error } = await supabase.storage
            .from(EXPENSE_RECEIPTS_BUCKET)
            .upload(receiptPath, file, { contentType: file.type });
          if (error) return error.message;
        }
        const { error } = await supabase.rpc("pay_expense_claim", {
          p_claim_id: claim.id,
          p_paid_on: paidOn,
          p_payment_receipt_path: receiptPath ?? undefined,
        });
        if (error) return describeError(error);
        await queryClient.invalidateQueries();
        toast.success("Claim paid and added to expenses");
        return null;
      }}
    >
      <Field label="Paid on" name="paid_on" type="date" required defaultValue={today()} />
      <FileField
        label="Payment receipt (optional)"
        name="payment_receipt"
        accept="application/pdf,image/png,image/jpeg,image/webp"
        help="e.g. a screenshot of the bank transfer. PDF or image, max 5 MB."
      />
    </FormDialog>
  );
}

function RejectButton({ claim }: { claim: Claim }) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  return (
    <FormDialog
      title="Reject claim"
      description={`${claim.title}, ${formatMoney(claim.amount)}. The player sees the reason on their page.`}
      submitLabel="Reject"
      trigger={
        <Button size="sm" variant="secondary" disabled={pending}>
          <X aria-hidden /> Reject
        </Button>
      }
      onSubmit={async (form) => {
        setPending(true);
        const note = String(form.get("note") ?? "").trim() || null;
        const { error } = await supabase
          .from("expense_claims")
          .update({ status: "rejected", admin_note: note })
          .eq("id", claim.id);
        setPending(false);
        if (error) return describeError(error);
        await queryClient.invalidateQueries();
        toast.success("Claim rejected");
        return null;
      }}
    >
      <Field label="Reason (optional)" name="note" maxLength={500} />
    </FormDialog>
  );
}
