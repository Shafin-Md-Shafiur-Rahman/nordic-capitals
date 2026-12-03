import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import {
  Field,
  FormError,
  LoadError,
  Loading,
  PageHeader,
  ModuleOnly,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { describeError, emptyToNull, formatIban, unwrap } from "@/lib/admin";

export const Route = createFileRoute("/admin/payment-account")({
  component: () => (
    <ModuleOnly module="payment_account">
      <PaymentAccountPage />
    </ModuleOnly>
  ),
});

function useClubSettings() {
  return useQuery({
    queryKey: ["club-settings"],
    queryFn: async () =>
      unwrap(await supabase.from("club_settings").select("*").eq("id", 1).single()),
  });
}

/** Same mod-97 check the database runs. */
function isValidIban(iban: string) {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const ch of rearranged) {
    const digits = /[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch;
    for (const d of digits) remainder = (remainder * 10 + Number(d)) % 97;
  }
  return remainder === 1;
}

function PaymentAccountPage() {
  const { data, isPending, error } = useClubSettings();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const account_name = emptyToNull(form.get("account_name"));
    const iban = emptyToNull(form.get("iban"))?.replace(/\s/g, "").toUpperCase() ?? null;
    const bic = emptyToNull(form.get("bic"))?.replace(/\s/g, "").toUpperCase() ?? null;
    if (iban && !isValidIban(iban))
      return setFormError("The IBAN isn't valid. Check it for typos.");
    if (bic && !/^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(bic))
      return setFormError("The BIC should be 8 or 11 characters, e.g. NDEAFIHH.");

    setFormError(null);
    setPending(true);
    const { error } = await supabase
      .from("club_settings")
      .update({ account_name, iban, bic })
      .eq("id", 1);
    setPending(false);
    if (error) return setFormError(describeError(error));
    await queryClient.invalidateQueries({ queryKey: ["club-settings"] });
    toast.success("Payment account saved");
  }

  return (
    <div className="max-w-md">
      <PageHeader
        title="Payment account"
        description="The club's bank account. Players pay here using their own reference number."
      />
      {isPending ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} />
      ) : (
        <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
          <Field
            label="Account name"
            name="account_name"
            autoComplete="off"
            defaultValue={data.account_name ?? ""}
            placeholder="Nordic Capitals ry"
          />
          <Field
            label="IBAN"
            name="iban"
            autoComplete="off"
            spellCheck={false}
            defaultValue={formatIban(data.iban)}
            placeholder="FI21 1234 5600 0007 85"
          />
          <Field
            label="BIC"
            name="bic"
            autoComplete="off"
            spellCheck={false}
            defaultValue={data.bic ?? ""}
            placeholder="NDEAFIHH"
          />
          <FormError message={formError} />
          <Button type="submit" disabled={pending} className="h-11 font-semibold">
            {pending ? "Saving…" : "Save"}
          </Button>
        </form>
      )}
    </div>
  );
}
