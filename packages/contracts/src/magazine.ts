import { z } from "zod";

export const MagazineArticleStatusSchema = z.enum([
  "DRAFT",
  "PENDING_SCIENTIFIC",
  "PENDING_TRACKING",
  "REVISION_REQUIRED",
  "PUBLISHED",
]);
export type MagazineArticleStatus = z.infer<typeof MagazineArticleStatusSchema>;

export const MAGAZINE_STATUS_LABELS: Record<MagazineArticleStatus, string> = {
  DRAFT: "پیش‌نویس",
  PENDING_SCIENTIFIC: "در انتظار تأیید مدیر علمی",
  PENDING_TRACKING: "در انتظار تأیید مدیر پیگیری",
  REVISION_REQUIRED: "نیازمند اصلاح",
  PUBLISHED: "منتشرشده",
};

export const CreateMagazineArticleDtoSchema = z.object({
  title: z.string().trim().min(3, "عنوان مقاله باید حداقل ۳ کاراکتر باشد").max(200),
  topic: z.string().trim().min(2, "موضوع مقاله باید حداقل ۲ کاراکتر باشد").max(120),
  contentHtml: z.string().trim().min(10, "متن مقاله بسیار کوتاه است").max(100000),
  bannerFileId: z.string().uuid("شناسه بنر نامعتبر است").nullable().optional(),
  submit: z.boolean().optional(),
});
export type CreateMagazineArticleDto = z.infer<typeof CreateMagazineArticleDtoSchema>;

export const UpdateMagazineArticleDtoSchema = CreateMagazineArticleDtoSchema.partial();
export type UpdateMagazineArticleDto = z.infer<typeof UpdateMagazineArticleDtoSchema>;

export const ReviewMagazineArticleDtoSchema = z.object({
  decision: z.enum(["APPROVED", "REVISION_REQUIRED"]),
  note: z.string().trim().max(2000).optional(),
});
export type ReviewMagazineArticleDto = z.infer<typeof ReviewMagazineArticleDtoSchema>;

export interface MagazineArticleDto {
  id: string;
  authorId: string;
  authorName: string;
  supervisorId: string | null;
  supervisorName: string | null;
  title: string;
  topic: string;
  contentHtml: string;
  bannerFileId: string | null;
  bannerOriginalName: string | null;
  status: MagazineArticleStatus;
  scientificReviewerName: string | null;
  scientificNote: string | null;
  scientificReviewedAt: string | null;
  trackingReviewerName: string | null;
  trackingNote: string | null;
  trackingReviewedAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
