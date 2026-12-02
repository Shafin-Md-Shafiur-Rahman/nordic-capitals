import { useCallback, useEffect, useState } from "react";
import Cropper, { type Area } from "react-easy-crop";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/** Size of the saved square photo, in pixels. */
const OUTPUT_SIZE = 800;

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    // Photos already on the site come from Supabase Storage, which allows this.
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The photo couldn't be opened."));
    image.src = src;
  });
}

/** Cuts the chosen square out of the photo and returns it as a JPEG file. */
async function cropToSquare(src: string, area: Area, name: string) {
  const image = await loadImage(src);
  const canvas = document.createElement("canvas");
  canvas.width = OUTPUT_SIZE;
  canvas.height = OUTPUT_SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser couldn't crop the photo.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
  context.imageSmoothingQuality = "high";
  context.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.9),
  );
  if (!blob) throw new Error("Your browser couldn't save the cropped photo.");
  return new File([blob], name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
}

/**
 * Square crop dialog. Drag to move the photo, use the slider (or pinch / scroll)
 * to zoom. The frame is locked to a square because the site shows photos as
 * squares and circles.
 *
 * Pass a File for a new photo, or a URL to reframe a photo already on the site.
 */
export function PhotoCropper({
  source,
  onCancel,
  onCropped,
  title = "Frame your photo",
}: {
  source: File | string | null;
  onCancel: () => void;
  onCropped: (file: File) => void | Promise<void>;
  title?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setError(null);
    if (!source) return setSrc(null);
    if (typeof source === "string") return setSrc(source);
    const url = URL.createObjectURL(source);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [source]);

  const onCropComplete = useCallback((_: Area, pixels: Area) => setArea(pixels), []);

  async function save() {
    if (!src || !area) return;
    setSaving(true);
    setError(null);
    try {
      const name = typeof source === "string" ? "photo.jpg" : (source?.name ?? "photo.jpg");
      await onCropped(await cropToSquare(src, area, name));
    } catch (e) {
      setError(e instanceof Error ? e.message : "The photo couldn't be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={!!source} onOpenChange={(open) => !open && !saving && onCancel()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Drag to move the photo and zoom so the face sits in the middle. The square is what
            people see on the site.
          </DialogDescription>
        </DialogHeader>
        <div className="relative aspect-square w-full overflow-hidden rounded-md bg-navy">
          {src && (
            <Cropper
              image={src}
              crop={crop}
              zoom={zoom}
              aspect={1}
              minZoom={1}
              maxZoom={4}
              objectFit="contain"
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={onCropComplete}
              showGrid
            />
          )}
        </div>
        <label className="flex items-center gap-3 text-sm">
          <span className="w-12 shrink-0 font-semibold">Zoom</span>
          <input
            type="range"
            min={1}
            max={4}
            step={0.01}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="w-full accent-[var(--navy)]"
            aria-label="Zoom"
          />
        </label>
        {error && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving || !area}>
            {saving ? "Saving…" : "Use this photo"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * A file input for forms that opens the square cropper when a photo is chosen,
 * then puts the cropped photo back into the input, so the form submits it as usual.
 */
export function CroppedPhotoInput({
  id,
  name,
  required,
  className,
  describedBy,
}: {
  id: string;
  name: string;
  required?: boolean;
  className?: string;
  describedBy?: string;
}) {
  const [input, setInput] = useState<HTMLInputElement | null>(null);
  const [pending, setPending] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  return (
    <div className="flex items-center gap-3">
      {preview && (
        <img
          src={preview}
          alt="Chosen photo"
          className="size-16 shrink-0 rounded-md object-cover"
        />
      )}
      <input
        ref={setInput}
        id={id}
        name={name}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        required={required}
        aria-describedby={describedBy}
        className={className}
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          if (file && file.type.startsWith("image/")) setPending(file);
        }}
      />
      <PhotoCropper
        source={pending}
        onCancel={() => {
          if (input) input.value = "";
          setPreview(null);
          setPending(null);
        }}
        onCropped={(file) => {
          if (input) {
            const transfer = new DataTransfer();
            transfer.items.add(file);
            input.files = transfer.files;
          }
          setPreview(URL.createObjectURL(file));
          setPending(null);
        }}
      />
    </div>
  );
}
