import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { checkJerseyNumber, JerseyNumberField, parseJersey } from "@/components/JerseyNumberField";
import { hetuBirthDate, isValidHetu } from "@/components/admin/player-form";
import { PlayingStyleFields, readPlayingStyle } from "@/components/PlayingStyleFields";
import { CroppedPhotoInput } from "@/components/PhotoCropper";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/site/ui";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import type { Enums } from "@/integrations/supabase/types";
import { checkImage, IMAGE_TYPES, PLAYER_FILES_BUCKET, playingRoleLabels } from "@/lib/players";

const title = "Register as a player — Nordic Capitals Cricket Club";
const description = "Sign up to play cricket with Nordic Capitals in Finland.";

export const Route = createFileRoute("/register")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
    ],
  }),
  component: RegisterPage,
});

function text(form: FormData, name: string) {
  const value = String(form.get(name) ?? "").trim();
  return value === "" ? null : value;
}

/**
 * A random version 4 UUID. crypto.randomUUID only exists on HTTPS pages, so this
 * builds one from crypto.getRandomValues, which also works over plain HTTP.
 * The storage policy only accepts file names in this format.
 */
function randomUuid() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Uploads a sign-up photo to the private bucket. Visitors can add files but never read them. */
async function uploadPrivate(file: File) {
  const path = `registrations/${randomUuid()}.${IMAGE_TYPES[file.type]}`;
  const { error } = await supabase.storage
    .from(PLAYER_FILES_BUCKET)
    .upload(path, file, { contentType: file.type });
  if (error) throw new Error("A photo couldn't be uploaded. Try a smaller image.");
  return path;
}

function RegisterPage() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [birthday, setBirthday] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(null);

    const firstName = text(form, "first_name");
    const lastName = text(form, "last_name");
    const email = text(form, "email");
    const postalCode = text(form, "postal_code");
    const phone = text(form, "phone");
    const whatsapp = text(form, "whatsapp");
    const ssn = text(form, "ssn")?.toUpperCase() ?? null;
    const photo = form.get("photo");
    const phonePattern = /^\+?[0-9 ]{5,20}$/;

    if (!firstName || !lastName || !email) return setError("Enter your name and email address.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setError("Check your email address.");
    if (!phone || !phonePattern.test(phone))
      return setError("Enter your phone number with country code, e.g. +358 40 123 4567.");
    if (!whatsapp || !phonePattern.test(whatsapp))
      return setError("Enter your WhatsApp number with country code, e.g. +358 40 123 4567.");
    if (!ssn) return setError("Enter your personal identity code (henkilötunnus).");
    if (!isValidHetu(ssn))
      return setError("Check your personal identity code. It looks like 131052-308T.");
    if (!form.get("batting_style")) return setError("Choose your batting style.");
    if (postalCode && !/^\d{5}$/.test(postalCode))
      return setError("The postal code should be 5 digits.");
    if (!(photo instanceof File) || photo.size === 0) return setError("Add a profile photo.");
    const photoProblem = checkImage(photo);
    if (photoProblem) return setError(photoProblem);
    const jersey = parseJersey(String(form.get("jersey_number") ?? ""));
    if (Number.isNaN(jersey)) return setError("The jersey number should be 0 to 999.");
    if (jersey !== null && (await checkJerseyNumber(jersey))?.taken)
      return setError(`Jersey number ${jersey} is already taken. Choose another number.`);
    if (form.get("consent") !== "on")
      return setError("Please accept how the club uses your details.");

    setPending(true);
    try {
      const photoPath = await uploadPrivate(photo);
      const { error: insertError } = await supabase.from("players").insert({
        first_name: firstName,
        last_name: lastName,
        email,
        phone,
        whatsapp,
        ssn,
        suomi_sports_id: text(form, "suomi_sports_id"),
        jersey_number: jersey,
        address: text(form, "address"),
        postal_code: postalCode,
        city: text(form, "city"),
        playing_role: (text(form, "playing_role") as Enums<"playing_role"> | null) ?? null,
        playing_style: readPlayingStyle(form),
        is_wicketkeeper: form.get("is_wicketkeeper") === "on",
        registration_photo_path: photoPath,
      });
      if (insertError) {
        console.error(insertError);
        throw new Error(
          insertError.code === "23505" && insertError.hint === "jersey_taken"
            ? `Jersey number ${jersey} was just taken. Choose another number.`
            : insertError.code === "23505"
              ? "This personal identity code is already registered. Contact the club if you need help."
              : insertError.code === "23514"
                ? "Some details aren't valid. Check your email, phone numbers, identity code and postal code."
                : "Your registration couldn't be sent. Try again in a moment.",
        );
      }
      // "Registration received" email. Best effort: the registration is saved either way.
      void supabase.functions
        .invoke("send-email", { body: { action: "registration_received", email } })
        .catch(() => undefined);
      setDone(firstName);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20">
        <CheckCircle2 className="size-12 text-emerald-600" aria-hidden />
        <h1 className="mt-4 text-4xl text-navy">Thanks, {done}!</h1>
        <p className="mt-4 text-lg text-muted-foreground">
          Your registration has been sent to the club. Once an admin approves it, you'll get a link
          to set up your player account, where you can see your payments and submit expenses.
        </p>
        <Link
          to="/"
          className="mt-8 inline-block font-semibold text-primary underline underline-offset-4"
        >
          Back to the home page
        </Link>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Join the club">
        Want to play for Nordic Capitals? Fill in your details and the club will review your
        registration. Already registered?{" "}
        <Link
          to="/signin"
          className="font-semibold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white"
        >
          Sign in
        </Link>
      </PageHeader>
      <div className="mx-auto max-w-3xl px-4 pt-14 pb-24">
        <form className="space-y-10" onSubmit={handleSubmit} noValidate>
          <fieldset className="grid gap-5 sm:grid-cols-2">
            <legend className="mb-4 font-display text-2xl text-navy">About you</legend>
            <TextField
              label="First name"
              name="first_name"
              placeholder="e.g. Rakib"
              required
              autoComplete="given-name"
            />
            <TextField
              label="Last name"
              name="last_name"
              placeholder="e.g. Hasan"
              required
              autoComplete="family-name"
            />
            <TextField
              label="Email"
              name="email"
              placeholder="name@example.com"
              type="email"
              required
              autoComplete="email"
            />
            <TextField
              label="Phone"
              name="phone"
              placeholder="+358 40 123 4567"
              type="tel"
              required
              autoComplete="tel"
              help="With country code"
            />
            <TextField
              label="WhatsApp"
              name="whatsapp"
              placeholder="+358 40 123 4567"
              type="tel"
              required
              help="Can be the same as your phone"
            />
            <TextField
              label="Personal identity code (henkilötunnus)"
              name="ssn"
              placeholder="DDMMYY-XXXX"
              required
              autoComplete="off"
              spellCheck={false}
              maxLength={11}
              onChange={(e) => setBirthday(hetuBirthDate(e.target.value))}
              help={
                birthday
                  ? `Birthday: ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${birthday}T00:00:00Z`))}. Only club admins can see the code.`
                  : "e.g. 131052-308T. Your birthday is taken from it. Only club admins can see the code."
              }
            />
            <TextField
              label="Suomi Sports ID"
              name="suomi_sports_id"
              placeholder="Optional"
              help="If you have one"
            />
            <JerseyNumberField id="register-jersey" label="Jersey number you'd like" />
            <TextField
              label="Address"
              name="address"
              placeholder="Street and number"
              autoComplete="street-address"
              className="sm:col-span-2"
            />
            <TextField
              label="Postal code"
              name="postal_code"
              placeholder="00100"
              inputMode="numeric"
              maxLength={5}
              autoComplete="postal-code"
            />
            <TextField
              label="City"
              name="city"
              placeholder="e.g. Helsinki"
              autoComplete="address-level2"
            />
          </fieldset>

          <fieldset className="grid gap-5 sm:grid-cols-2">
            <legend className="mb-4 font-display text-2xl text-navy">Cricket</legend>
            <div className="space-y-2">
              <Label htmlFor="playing_role">Playing role</Label>
              <select
                id="playing_role"
                name="playing_role"
                className="field-control h-11"
                defaultValue=""
              >
                <option value="">Choose…</option>
                {Object.entries(playingRoleLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="hidden sm:block" />
            <PlayingStyleFields idPrefix="register" requireBatting selectClassName="h-11" />
            <label className="flex items-center gap-2 sm:col-span-2">
              <input type="checkbox" name="is_wicketkeeper" className="size-5" />I keep wicket
            </label>
          </fieldset>

          <fieldset className="grid gap-5 sm:grid-cols-2">
            <legend className="mb-1 font-display text-2xl text-navy">Photo</legend>
            <p className="text-muted-foreground sm:col-span-2">PNG, JPG or WebP, up to 5 MB.</p>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="register-photo">
                Profile photo<span className="text-ball"> *</span>
              </Label>
              <CroppedPhotoInput
                id="register-photo"
                name="photo"
                required
                describedBy="register-photo-help"
                className="field-control h-auto py-2"
              />
              <p id="register-photo-help" className="text-sm text-muted-foreground">
                A clear head-and-shoulders photo. You choose the square that's shown on the squad
                page if you're approved.
              </p>
            </div>
          </fieldset>

          <label className="flex items-start gap-3 rounded-xl border border-border bg-card shadow-card p-4">
            <input type="checkbox" name="consent" className="mt-1 size-5 shrink-0" required />
            <span className="text-sm">
              I agree that Nordic Capitals stores these details, including my personal identity
              code, and my photo to manage my membership and payments. If I'm approved, the website
              shows my name, profile photo, playing role, batting and bowling style, and whether I'm
              captain, vice-captain or wicketkeeper. If I'm also in the club management, my email,
              phone and WhatsApp are shown on the club page too. Everything else, including my
              identity code, address and payments, is seen only by club admins.
            </span>
          </label>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
            >
              {error}
            </p>
          )}

          <Button
            type="submit"
            size="lg"
            disabled={pending}
            className="h-12 px-8 text-base font-semibold"
          >
            {pending ? "Sending…" : "Send registration"}
          </Button>
        </form>
      </div>
    </div>
  );
}

function TextField({
  label,
  name,
  help,
  className,
  ...props
}: { label: string; name: string; help?: string } & React.ComponentProps<"input">) {
  const id = `register-${name}`;
  return (
    <div className={`space-y-2 ${className ?? ""}`}>
      <Label htmlFor={id}>
        {label}
        {props.required && <span className="text-ball"> *</span>}
      </Label>
      <Input
        id={id}
        name={name}
        className={props.type === "file" ? "h-auto py-2" : "h-11"}
        aria-describedby={help ? `${id}-help` : undefined}
        {...props}
      />
      {help && (
        <p id={`${id}-help`} className="text-sm text-muted-foreground">
          {help}
        </p>
      )}
    </div>
  );
}
