import { useState, type ChangeEvent } from "react";
import { UserRound } from "../../shared/icons/index.js";
import {
  ProfileAvatarDtoSchema,
  type ProfileAvatarDto,
} from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
import { Button } from "../../shared/ui/Button.js";
import { useAuth } from "./AuthContext.js";

export function ProfileAvatar({
  src,
  large = false,
  initials,
}: {
  src?: string | null | undefined;
  large?: boolean;
  initials?: string | undefined;
}) {
  const [failedImage, setFailedImage] = useState<string | null>(null);
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#CDECE9] text-[#086966] ${large ? "h-20 w-20" : "h-7 w-7"}`}
    >
      {src?.startsWith("data:image/jpeg;base64,") && src !== failedImage ? (
        <img
          src={src}
          alt=""
          className="h-full w-full object-cover"
          onError={() => setFailedImage(src)}
        />
      ) : initials ? (
        <strong className={large ? "text-2xl" : "text-xs"}>{initials}</strong>
      ) : (
        <UserRound className={large ? "h-10 w-10" : "h-4 w-4"} />
      )}
    </span>
  );
}

async function prepareAvatar(file: File): Promise<string> {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 5 * 1024 * 1024
  ) {
    throw new Error(
      "تصویر JPG، PNG یا WebP با حجم حداکثر ۵ مگابایت انتخاب کنید.",
    );
  }
  const photo = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 192;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("آماده‌سازی عکس ممکن نبود.");
    const side = Math.min(photo.width, photo.height);
    context.fillStyle = "#fff";
    context.fillRect(0, 0, 192, 192);
    context.drawImage(
      photo,
      (photo.width - side) / 2,
      (photo.height - side) / 2,
      side,
      side,
      0,
      0,
      192,
      192,
    );
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    photo.close();
  }
}

export function ProfileAvatarEditor() {
  const { currentUser, updateAvatar } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(file: File | null) {
    if (!currentUser || busy) return;
    setBusy(true);
    setError(null);
    try {
      const input = ProfileAvatarDtoSchema.parse({
        avatarUrl: file ? await prepareAvatar(file) : null,
      });
      const result = await apiClient.post<ProfileAvatarDto>(
        "/auth/avatar",
        input,
      );
      updateAvatar(currentUser.id, result.avatarUrl);
    } catch (cause) {
      setError(
        cause instanceof Error && cause.message.startsWith("تصویر")
          ? cause.message
          : "ذخیرهٔ عکس پروفایل ممکن نبود. دوباره تلاش کنید.",
      );
    } finally {
      setBusy(false);
    }
  }

  function selectPhoto(event: ChangeEvent<HTMLInputElement>) {
    const photo = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (photo) void save(photo);
  }

  return (
    <div className="space-y-2 border-b border-[var(--line)] pb-4">
      <div className="flex items-center gap-3">
        <ProfileAvatar src={currentUser?.avatarUrl} large />
        <div className="min-w-0 space-y-2">
          <label className="block text-xs font-semibold">
            عکس پروفایل
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy}
              onChange={selectPhoto}
              className="mt-1 block w-full text-xs"
            />
          </label>
          {currentUser?.avatarUrl && (
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => void save(null)}
            >
              استفاده از عکس پیش‌فرض
            </Button>
          )}
        </div>
      </div>
      {busy && (
        <p role="status" className="text-xs">
          در حال ذخیرهٔ عکس…
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
