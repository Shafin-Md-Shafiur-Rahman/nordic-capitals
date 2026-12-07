import { CheckCircle2, Send } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function FormField({
  label,
  name,
  required,
  className,
  ...props
}: { label: string; name: string } & React.ComponentProps<"input">) {
  const id = `contact-${name}`;
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id}>
        {label}
        {required && <span className="text-ball"> *</span>}
      </Label>
      <Input id={id} name={name} required={required} className="h-11" {...props} />
    </div>
  );
}

/** The website's contact form. Messages arrive in the admin panel's inbox. */
export function ContactForm({ className }: { className?: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    // Bots fill in the hidden field; people don't see it.
    if (text("website")) return setSentTo(text("email"));
    const name = text("name");
    const email = text("email");
    const message = text("message");
    if (!name) return setError("Enter your name.");
    if (!EMAIL.test(email)) return setError("Enter a valid email address so we can reply.");
    if (!message) return setError("Write your message.");
    if (message.length > 5000)
      return setError("The message is too long (5000 characters at most).");

    setError(null);
    setPending(true);
    const { error: rpcError } = await supabase.rpc("submit_contact_message", {
      p_name: name,
      p_email: email,
      p_phone: text("phone"),
      p_subject: text("subject"),
      p_message: message,
    });
    setPending(false);
    if (rpcError)
      return setError(
        rpcError.message.includes("Too many")
          ? "Too many messages from you just now. Try again in an hour."
          : "Your message couldn't be sent. Try again, or email us directly.",
      );
    setSentTo(email);
  }

  if (sentTo)
    return (
      <div className={cn("flex flex-col items-center justify-center py-10 text-center", className)}>
        <CheckCircle2 className="size-12 text-emerald-600" aria-hidden />
        <h3 className="mt-4 text-3xl text-navy">Thank you!</h3>
        <p className="mt-2 max-w-sm text-muted-foreground">
          Your message has reached the club. A board member will reply to{" "}
          <strong className="text-navy">{sentTo}</strong>.
        </p>
        <Button variant="secondary" className="mt-6" onClick={() => setSentTo(null)}>
          Send another message
        </Button>
      </div>
    );

  return (
    <form onSubmit={handleSubmit} noValidate className={cn("grid gap-4 sm:grid-cols-2", className)}>
      <FormField label="Your name" name="name" required autoComplete="name" maxLength={120} />
      <FormField
        label="Email"
        name="email"
        type="email"
        required
        autoComplete="email"
        maxLength={254}
      />
      <FormField label="Phone" name="phone" type="tel" autoComplete="tel" maxLength={40} />
      <FormField
        label="Subject"
        name="subject"
        maxLength={200}
        placeholder="e.g. Joining the club"
      />
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="contact-message">
          Message<span className="text-ball"> *</span>
        </Label>
        <textarea
          id="contact-message"
          name="message"
          required
          rows={6}
          maxLength={5000}
          className="field-control w-full resize-y py-2 leading-relaxed"
        />
      </div>
      {/* Honeypot: hidden from people, tempting for bots. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {error && (
        <p role="alert" className="text-sm text-ball sm:col-span-2">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
        <p className="text-xs text-muted-foreground">We use your details only to reply to you.</p>
        <Button type="submit" size="lg" disabled={pending}>
          <Send aria-hidden /> {pending ? "Sending…" : "Send message"}
        </Button>
      </div>
    </form>
  );
}
