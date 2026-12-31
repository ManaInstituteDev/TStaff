import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  hasEffectiveRole,
  MAGAZINE_STATUS_LABELS,
  type MagazineArticleDto,
  type MagazineArticleStatus,
} from "@tstaff/contracts";
import {
  BookOpen,
  CheckCircle2,
  FileUp,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from "../../shared/icons/index.js";
import { useAuth } from "../auth/AuthContext.js";
import { apiClient } from "../../shared/api-client.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { PageHeader } from "../../shared/ui/PageHeader.js";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../shared/ui/StateFeedback.js";
import { MagazineBannerImage } from "./MagazineBannerImage.js";
import { RichTextEditor } from "./RichTextEditor.js";
import { sanitizeRichHtml } from "./sanitize-html.js";
import { isManagerRole, useConfirm } from "../../shared/ui/ConfirmDialog.js";

type Notice = (
  type: "success" | "error" | "info" | "warning",
  title: string,
  message?: string,
) => void;

const STATUS_BADGE: Record<
  MagazineArticleStatus,
  "neutral" | "info" | "warning" | "danger" | "success"
> = {
  DRAFT: "neutral",
  PENDING_SCIENTIFIC: "warning",
  PENDING_TRACKING: "info",
  REVISION_REQUIRED: "danger",
  PUBLISHED: "success",
};

const ARTICLE_HTML_CLASSES =
  "text-sm leading-8 text-[#162F48] [&_a]:text-[#087674] [&_a]:underline [&_blockquote]:my-3 [&_blockquote]:border-r-4 [&_blockquote]:border-[#355657]/40 [&_blockquote]:bg-[#edf6f6]/50 [&_blockquote]:py-2 [&_blockquote]:pr-4 [&_h2]:my-3 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:my-2 [&_h3]:text-lg [&_h3]:font-bold [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pr-6 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pr-6";

export const MagazinePage: React.FC<{ onNotify: Notice }> = ({ onNotify }) => {
  const { currentUser } = useAuth();
  const confirm = useConfirm();
  const roles = useMemo(
    () =>
      currentUser?.roles?.length
        ? currentUser.roles
        : currentUser?.role
          ? [currentUser.role]
          : [],
    [currentUser],
  );
  const canWrite = currentUser?.stage === "INTERN";
  const canReview =
    roles.includes("SCIENTIFIC_SUPERVISOR") ||
    roles.includes("TRACKING_DIRECTOR") ||
    roles.includes("EXECUTIVE_DIRECTOR");
  const isTrackingReviewer =
    roles.includes("TRACKING_DIRECTOR") || roles.includes("EXECUTIVE_DIRECTOR");
  const canDelete =
    hasEffectiveRole(roles, "TRACKING_DIRECTOR") ||
    hasEffectiveRole(roles, "SYSTEM_ADMIN");

  const [tab, setTab] = useState<"published" | "mine" | "reviews">("published");
  const [search, setSearch] = useState("");
  const [published, setPublished] = useState<MagazineArticleDto[]>([]);
  const [mine, setMine] = useState<MagazineArticleDto[]>([]);
  const [reviews, setReviews] = useState<MagazineArticleDto[]>([]);
  const [readingArticle, setReadingArticle] = useState<MagazineArticleDto | null>(null);

  // Editor state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState("");
  const [contentHtml, setContentHtml] = useState("");
  const [bannerFileId, setBannerFileId] = useState<string | null>(null);
  const [bannerName, setBannerName] = useState<string | null>(null);
  const [uploadingBanner, setUploadingBanner] = useState(false);

  // Review note state
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : "";
      const [pubList, myList, revList] = await Promise.all([
        apiClient.get<MagazineArticleDto[]>(`/magazine${qs}`),
        canWrite
          ? apiClient.get<MagazineArticleDto[]>("/magazine/mine")
          : Promise.resolve([]),
        canReview
          ? apiClient.get<MagazineArticleDto[]>("/magazine/reviews")
          : Promise.resolve([]),
      ]);
      setPublished(pubList);
      setMine(myList);
      setReviews(revList);
    } catch (err) {
      setError(err instanceof Error ? err.message : "دریافت مقالات مجله ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }, [canReview, canWrite, search]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openNewEditor = () => {
    setEditingId(null);
    setTitle("");
    setTopic("");
    setContentHtml("");
    setBannerFileId(null);
    setBannerName(null);
    setEditorOpen(true);
    setReadingArticle(null);
  };

  const openEditEditor = (article: MagazineArticleDto) => {
    setEditingId(article.id);
    setTitle(article.title);
    setTopic(article.topic);
    setContentHtml(article.contentHtml);
    setBannerFileId(article.bannerFileId);
    setBannerName(article.bannerOriginalName);
    setEditorOpen(true);
    setReadingArticle(null);
  };

  const handleBannerUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingBanner(true);
    try {
      const uploaded = await apiClient.upload<{ id: string; originalName: string }>(
        "/files/visual-report",
        file,
      );
      setBannerFileId(uploaded.id);
      setBannerName(uploaded.originalName);
      onNotify("success", "بنر بارگذاری شد");
    } catch (err) {
      onNotify(
        "error",
        "بارگذاری بنر انجام نشد",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setUploadingBanner(false);
    }
  };

  const handleSave = async (submit: boolean) => {
    if (title.trim().length < 3) {
      onNotify("warning", "عنوان مقاله باید حداقل ۳ کاراکتر باشد");
      return;
    }
    if (topic.trim().length < 2) {
      onNotify("warning", "موضوع مقاله را وارد کنید");
      return;
    }
    const cleanHtml = sanitizeRichHtml(contentHtml);
    if (cleanHtml.replace(/<[^>]+>/g, "").trim().length < 5) {
      onNotify("warning", "متن مقاله نمی‌تواند خالی یا بسیار کوتاه باشد");
      return;
    }

    if (isManagerRole(currentUser?.role)) {
      const confirmed = await confirm({
        title: submit ? "ارسال مقاله برای تأیید" : "ذخیره پیش‌نویس مقاله",
        message: submit
          ? `آیا از ارسال مقاله «${title.trim()}» برای بررسی و تأیید مطمئن هستید؟`
          : `آیا از ذخیره پیش‌نویس مقاله «${title.trim()}» مطمئن هستید؟`,
      });
      if (!confirmed) return;
    }

    setBusy(true);
    try {
      const payload = {
        title: title.trim(),
        topic: topic.trim(),
        contentHtml: cleanHtml,
        bannerFileId,
        submit,
      };
      if (editingId) {
        await apiClient.patch(`/magazine/${encodeURIComponent(editingId)}`, payload);
      } else {
        await apiClient.post("/magazine", payload);
      }
      onNotify(
        "success",
        submit ? "مقاله برای تأیید مدیر علمی ارسال شد" : "پیش‌نویس مقاله ذخیره شد",
      );
      setEditorOpen(false);
      setTab("mine");
      await loadData();
    } catch (err) {
      onNotify(
        "error",
        "ذخیره مقاله انجام نشد",
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitExisting = async (id: string) => {
    if (isManagerRole(currentUser?.role)) {
      const confirmed = await confirm({
        title: "ارسال مقاله برای تأیید",
        message: "آیا از ارسال این مقاله برای بررسی مدیر علمی مطمئن هستید؟",
      });
      if (!confirmed) return;
    }
    setBusy(true);
    try {
      await apiClient.post(`/magazine/${encodeURIComponent(id)}/submit`, {});
      onNotify("success", "مقاله برای تأیید مدیر علمی ارسال شد");
      await loadData();
    } catch (err) {
      onNotify("error", "ارسال مقاله انجام نشد", err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const handleReview = async (
    article: MagazineArticleDto,
    phase: "scientific" | "tracking",
    decision: "APPROVED" | "REVISION_REQUIRED",
  ) => {
    const note = (reviewNotes[article.id] ?? "").trim();
    if (decision === "REVISION_REQUIRED" && !note) {
      onNotify("warning", "برای درخواست اصلاح، ثبت توضیح الزامی است");
      return;
    }
    const confirmed = await confirm({
      title:
        decision === "APPROVED"
          ? phase === "scientific"
            ? "تأیید علمی مقاله"
            : "تأیید نهایی و انتشار مقاله"
          : "درخواست اصلاح مقاله",
      message:
        decision === "APPROVED"
          ? phase === "scientific"
            ? `آیا از تأیید علمی مقاله «${article.title}» و ارسال آن به مدیر پیگیری مطمئن هستید؟`
            : `آیا از تأیید نهایی و انتشار مقاله «${article.title}» در مجله مطمئن هستید؟`
          : `آیا از ثبت درخواست اصلاح برای مقاله «${article.title}» مطمئن هستید؟`,
      variant: decision === "REVISION_REQUIRED" ? "danger" : "default",
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      const endpoint =
        phase === "scientific"
          ? `/magazine/${encodeURIComponent(article.id)}/scientific-review`
          : `/magazine/${encodeURIComponent(article.id)}/tracking-review`;
      await apiClient.post(endpoint, { decision, ...(note ? { note } : {}) });
      onNotify(
        decision === "APPROVED" ? "success" : "warning",
        decision === "APPROVED"
          ? phase === "scientific"
            ? "تأیید علمی ثبت و به مدیر پیگیری ارسال شد"
            : "مقاله تأیید نهایی و در مجله منتشر شد"
          : "درخواست اصلاح به پژوهشگر ابلاغ شد",
      );
      setReviewNotes((prev) => ({ ...prev, [article.id]: "" }));
      setReadingArticle(null);
      await loadData();
    } catch (err) {
      onNotify("error", "ثبت نظر انجام نشد", err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (article: MagazineArticleDto) => {
    const confirmed = await confirm({
      title: "حذف مقاله از مجله",
      message: `آیا از حذف کامل مقاله «${article.title}» از سامانه مطمئن هستید؟ این عملیات قابل بازگشت نیست.`,
      variant: "danger",
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      await apiClient.delete(`/magazine/${encodeURIComponent(article.id)}`);
      onNotify("success", "مقاله از مجله حذف شد");
      if (readingArticle?.id === article.id) setReadingArticle(null);
      await loadData();
    } catch (err) {
      onNotify("error", "حذف مقاله انجام نشد", err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  if (readingArticle) {
    const safeHtml = sanitizeRichHtml(readingArticle.contentHtml);
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setReadingArticle(null)}
          >
            بازگشت به مجله
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={STATUS_BADGE[readingArticle.status]} size="sm">
              {MAGAZINE_STATUS_LABELS[readingArticle.status]}
            </Badge>
            {canDelete && (
              <Button
                type="button"
                size="sm"
                variant="danger"
                icon={<Trash2 className="h-3.5 w-3.5" />}
                loading={busy}
                onClick={() => void handleDelete(readingArticle)}
              >
                حذف مقاله
              </Button>
            )}
          </div>
        </div>

        <Card variant="elevated" className="overflow-hidden p-0">
          {readingArticle.bannerFileId && (
            <MagazineBannerImage
              fileId={readingArticle.bannerFileId}
              alt={readingArticle.title}
              className="h-64 w-full object-cover sm:h-80"
            />
          )}
          <div className="space-y-4 p-5 sm:p-8">
            <div className="space-y-2">
              <Badge variant="info" size="sm">
                {readingArticle.topic}
              </Badge>
              <h1 className="text-2xl font-bold text-[#294749]">
                {readingArticle.title}
              </h1>
              <p className="text-xs text-[#526e70]">
                نویسنده: <strong className="text-[#294749]">{readingArticle.authorName}</strong>
                {readingArticle.publishedAt && (
                  <>
                    {" "}
                    · تاریخ انتشار:{" "}
                    {new Date(readingArticle.publishedAt).toLocaleDateString("fa-IR")}
                  </>
                )}
              </p>
            </div>
            <div
              className={`border-t border-[var(--line)] pt-5 ${ARTICLE_HTML_CLASSES}`}
              dangerouslySetInnerHTML={{ __html: safeHtml }}
            />
          </div>
        </Card>
      </div>
    );
  }

  if (editorOpen) {
    return (
      <div className="space-y-5">
        <PageHeader
          title={editingId ? "ویرایش مقاله مجله" : "نگارش مقاله جدید در مجله"}
          subtitle="پس از ارسال، مقاله ابتدا برای تأیید مدیر علمی و سپس برای تأیید و انتشار نهایی مدیر پیگیری فرستاده می‌شود."
          actions={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setEditorOpen(false)}
            >
              انصراف
            </Button>
          }
        />

        <Card variant="default" className="space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-bold text-[#294749]">
              بنر هدر مقاله (تصویر PNG / JPG / WEBP)
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                disabled={uploadingBanner}
                onChange={(e) => void handleBannerUpload(e.target.files?.[0])}
                className="mt-1.5 block w-full rounded-xl border border-[var(--line)] bg-white p-2 text-xs font-normal"
              />
            </label>
            {uploadingBanner && (
              <p className="text-xs text-[#526e70]">در حال بارگذاری بنر...</p>
            )}
            {bannerFileId && (
              <div className="overflow-hidden rounded-xl border border-[var(--line)]">
                <MagazineBannerImage
                  fileId={bannerFileId}
                  alt="پیش‌نمایش بنر مقاله"
                  className="h-52 w-full object-cover"
                />
                <div className="flex items-center justify-between bg-[#edf6f6] px-3 py-2 text-xs">
                  <span className="truncate">{bannerName || "بنر مقاله"}</span>
                  <button
                    type="button"
                    className="font-semibold text-[#B43A31] hover:underline"
                    onClick={() => {
                      setBannerFileId(null);
                      setBannerName(null);
                    }}
                  >
                    حذف بنر
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-bold text-[#294749]">
              عنوان مقاله
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={200}
                placeholder="عنوان جذاب و دقیق مقاله..."
                className="mt-1 w-full rounded-xl border border-[var(--line)] bg-white px-3 py-2.5 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-bold text-[#294749]">
              موضوع
              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                maxLength={120}
                placeholder="مثلاً سیاست‌گذاری، اقتصاد، فرهنگ..."
                className="mt-1 w-full rounded-xl border border-[var(--line)] bg-white px-3 py-2.5 text-sm font-normal"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-[#294749]">متن مقاله</span>
            <RichTextEditor value={contentHtml} onChange={setContentHtml} />
          </div>

          <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--line)] pt-4">
            <Button
              type="button"
              variant="secondary"
              loading={busy}
              disabled={uploadingBanner}
              onClick={() => void handleSave(false)}
            >
              ذخیره پیش‌نویس
            </Button>
            <Button
              type="button"
              variant="primary"
              icon={<FileUp className="h-4 w-4" />}
              loading={busy}
              disabled={uploadingBanner}
              onClick={() => void handleSave(true)}
            >
              ارسال برای تأیید مدیر علمی
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="مجله پژوهشی"
        subtitle="مطالب و مقالات تأییدشدهٔ پژوهشگران شبکه."
        actions={
          canWrite ? (
            <Button
              type="button"
              variant="primary"
              size="sm"
              icon={<Plus className="h-4 w-4" />}
              onClick={openNewEditor}
            >
              نوشتن مقاله جدید
            </Button>
          ) : undefined
        }
      />

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={tab === "published" ? "primary" : "secondary"}
          onClick={() => setTab("published")}
        >
          مقالات منتشرشده ({published.length.toLocaleString("fa-IR")})
        </Button>
        {canWrite && (
          <Button
            type="button"
            size="sm"
            variant={tab === "mine" ? "primary" : "secondary"}
            onClick={() => setTab("mine")}
          >
            مقالات من ({mine.length.toLocaleString("fa-IR")})
          </Button>
        )}
        {canReview && (
          <Button
            type="button"
            size="sm"
            variant={tab === "reviews" ? "primary" : "secondary"}
            onClick={() => setTab("reviews")}
          >
            کارتابل تأیید مقالات ({reviews.length.toLocaleString("fa-IR")})
          </Button>
        )}
      </div>

      {tab === "published" && (
        <Card variant="default" padding="sm">
          <div className="relative">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526e70]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جست‌وجو در عنوان یا موضوع مقالات..."
              className="w-full rounded-xl border border-[var(--line)] bg-white py-2 pr-9 pl-3 text-sm"
            />
          </div>
        </Card>
      )}

      {loading ? (
        <LoadingState message="در حال دریافت مقالات مجله..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : tab === "published" ? (
        published.length === 0 ? (
          <EmptyState
            title="هنوز مقاله‌ای در مجله منتشر نشده است"
            description="پس از نگارش توسط پژوهشگر و تأیید مدیر علمی و مدیر پیگیری، مقالات اینجا منتشر می‌شوند."
            icon={<BookOpen className="h-8 w-8 text-[#355657]" />}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {published.map((article) => (
              <Card
                key={article.id}
                variant="default"
                className="flex cursor-pointer flex-col overflow-hidden p-0 transition hover:border-[#355657]"
              >
                <button
                  type="button"
                  className="flex h-full flex-col text-start"
                  onClick={() => setReadingArticle(article)}
                >
                  {article.bannerFileId ? (
                    <MagazineBannerImage
                      fileId={article.bannerFileId}
                      alt={article.title}
                      className="h-44 w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-36 w-full items-center justify-center bg-[#edf6f6] text-[#355657]">
                      <BookOpen className="h-9 w-9" />
                    </div>
                  )}
                  <div className="flex flex-1 flex-col gap-2 p-4">
                    <div>
                      <Badge variant="info" size="sm">
                        {article.topic}
                      </Badge>
                    </div>
                    <h3 className="text-base font-bold text-[#294749]">
                      {article.title}
                    </h3>
                    <p className="mt-auto text-xs text-[#526e70]">
                      {article.authorName}
                      {article.publishedAt && (
                        <>
                          {" "}
                          · {new Date(article.publishedAt).toLocaleDateString("fa-IR")}
                        </>
                      )}
                    </p>
                  </div>
                </button>
                {canDelete && (
                  <div className="flex justify-end border-t border-[var(--line)] bg-[var(--surface-muted)] px-3 py-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      icon={<Trash2 className="h-3.5 w-3.5" />}
                      loading={busy}
                      onClick={() => void handleDelete(article)}
                    >
                      حذف مقاله
                    </Button>
                  </div>
                )}
              </Card>
            ))}
          </div>
        )
      ) : tab === "mine" ? (
        mine.length === 0 ? (
          <EmptyState
            title="هنوز مقاله‌ای ثبت نکرده‌اید"
            description="برای نوشتن اولین مقالهٔ خود روی دکمهٔ «نوشتن مقاله جدید» کلیک کنید."
            icon={<BookOpen className="h-8 w-8 text-[#355657]" />}
          />
        ) : (
          <div className="space-y-3">
            {mine.map((article) => (
              <Card key={article.id} variant="default" className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#294749]">
                      {article.title}
                    </h3>
                    <p className="text-xs text-[#526e70]">
                      موضوع: {article.topic} · آخرین ویرایش:{" "}
                      {new Date(article.updatedAt).toLocaleDateString("fa-IR")}
                    </p>
                  </div>
                  <Badge variant={STATUS_BADGE[article.status]} size="sm">
                    {MAGAZINE_STATUS_LABELS[article.status]}
                  </Badge>
                </div>
                {(article.scientificNote || article.trackingNote) && (
                  <div className="space-y-1 rounded-xl bg-[#edf6f6]/70 p-2.5 text-xs text-[#294749]">
                    {article.scientificNote && (
                      <p>
                        <strong>بازخورد مدیر علمی: </strong>
                        {article.scientificNote}
                      </p>
                    )}
                    {article.trackingNote && (
                      <p>
                        <strong>بازخورد مدیر پیگیری: </strong>
                        {article.trackingNote}
                      </p>
                    )}
                  </div>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setReadingArticle(article)}
                  >
                    مشاهده مقاله
                  </Button>
                  {canDelete && (
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      icon={<Trash2 className="h-3.5 w-3.5" />}
                      loading={busy}
                      onClick={() => void handleDelete(article)}
                    >
                      حذف مقاله
                    </Button>
                  )}
                  {(article.status === "DRAFT" ||
                    article.status === "REVISION_REQUIRED") && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => openEditEditor(article)}
                      >
                        ویرایش
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        loading={busy}
                        onClick={() => void handleSubmitExisting(article.id)}
                      >
                        ارسال برای تأیید مدیر علمی
                      </Button>
                    </>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )
      ) : reviews.length === 0 ? (
        <EmptyState
          title="مقاله‌ای در صف تأیید نیست"
          description="مقالات ارسال‌شده توسط پژوهشگران برای بررسی علمی یا انتشار نهایی اینجا نمایش داده می‌شوند."
          icon={<CheckCircle2 className="h-8 w-8 text-[#087674]" />}
        />
      ) : (
        <div className="space-y-3">
          {reviews.map((article) => {
            const canScientific = article.status === "PENDING_SCIENTIFIC";
            const canTracking =
              article.status === "PENDING_TRACKING" && isTrackingReviewer;
            return (
              <Card key={article.id} variant="elevated" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#294749]">
                      {article.title}
                    </h3>
                    <p className="text-xs text-[#526e70]">
                      نویسنده: {article.authorName} · موضوع: {article.topic}
                    </p>
                  </div>
                  <Badge variant={STATUS_BADGE[article.status]} size="sm">
                    {MAGAZINE_STATUS_LABELS[article.status]}
                  </Badge>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setReadingArticle(article)}
                  >
                    مطالعه متن کامل و بنر
                  </Button>
                  {canDelete && (
                    <Button
                      type="button"
                      size="sm"
                      variant="danger"
                      icon={<Trash2 className="h-3.5 w-3.5" />}
                      loading={busy}
                      onClick={() => void handleDelete(article)}
                    >
                      حذف مقاله
                    </Button>
                  )}
                </div>

                {(canScientific || canTracking) && (
                  <div className="space-y-2 border-t border-[var(--line)] pt-3">
                    <textarea
                      rows={2}
                      placeholder="نظر یا دلیل درخواست اصلاح..."
                      value={reviewNotes[article.id] ?? ""}
                      onChange={(e) =>
                        setReviewNotes((prev) => ({
                          ...prev,
                          [article.id]: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-[var(--line)] bg-white p-2.5 text-xs"
                    />
                    <div className="flex flex-wrap justify-end gap-2">
                      {canScientific && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            icon={<RotateCcw className="h-3.5 w-3.5" />}
                            loading={busy}
                            onClick={() =>
                              void handleReview(
                                article,
                                "scientific",
                                "REVISION_REQUIRED",
                              )
                            }
                          >
                            درخواست اصلاح
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            loading={busy}
                            onClick={() =>
                              void handleReview(article, "scientific", "APPROVED")
                            }
                          >
                            تأیید علمی و ارسال برای مدیر پیگیری
                          </Button>
                        </>
                      )}
                      {canTracking && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            icon={<RotateCcw className="h-3.5 w-3.5" />}
                            loading={busy}
                            onClick={() =>
                              void handleReview(
                                article,
                                "tracking",
                                "REVISION_REQUIRED",
                              )
                            }
                          >
                            درخواست اصلاح
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="primary"
                            loading={busy}
                            onClick={() =>
                              void handleReview(article, "tracking", "APPROVED")
                            }
                          >
                            تأیید نهایی و انتشار در مجله
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
