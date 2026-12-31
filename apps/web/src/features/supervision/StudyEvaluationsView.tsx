import { RecordedAt } from "../../shared/ui/RecordedAt.js";
import React, { useCallback, useEffect, useState } from "react";
import { useAutoRefresh } from "../../shared/useAutoRefresh.js";
import { CheckCircle2, Clock, GraduationCap, RotateCcw, Sparkles, UserCheck } from "../../shared/icons/index.js";
import type {
  StudyDocumentSnapshot,
  StudyExamPayload,
  StudyExamSubmission,
} from "@tstaff/contracts";
import { SendStudyExamModal, ViewStudyExamResultModal } from "./StudyExamModals.js";
import { apiClient } from "../../shared/api-client.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { Modal } from "../../shared/ui/Modal.js";
import { PageHeader } from "../../shared/ui/PageHeader.js";
import { EmptyState, LoadingState } from "../../shared/ui/StateFeedback.js";
import { useConfirm } from "../../shared/ui/ConfirmDialog.js";

type Notice = (type: "success" | "error" | "info" | "warning", title: string, message?: string) => void;

interface PendingEvaluationItem {
  id: string;
  userId: string;
  status: "PENDING" | "APPROVED" | "REVISION_REQUIRED";
  notes?: string;
  feedback?: string;
  completedDocuments: StudyDocumentSnapshot[];
  examPayload?: StudyExamPayload | null;
  examSubmission?: StudyExamSubmission | null;
  createdAt: string;
  updatedAt?: string;
  userFullName?: string;
  userPhone?: string;
  user?: {
    id: string;
    fullName?: string;
    phoneNumber: string;
  };
}

export const StudyEvaluationsView: React.FC<{ onNotify: Notice }> = ({ onNotify }) => {
  const confirm = useConfirm();
  const [evaluations, setEvaluations] = useState<PendingEvaluationItem[]>([]);
  const [examArchive, setExamArchive] = useState<PendingEvaluationItem[]>([]);
  const [activeTab, setActiveTab] = useState<"pending" | "archive">("pending");
  const [loading, setLoading] = useState(true);
  const [selectedEvaluation, setSelectedEvaluation] = useState<PendingEvaluationItem | null>(null);
  const [examTarget, setExamTarget] = useState<PendingEvaluationItem | null>(null);
  const [examResultTarget, setExamResultTarget] = useState<PendingEvaluationItem | null>(null);
  const [feedbackNotes, setFeedbackNotes] = useState("");
  const [score, setScore] = useState("");
  const [isDeciding, setIsDeciding] = useState(false);

  const fetchEvaluations = useCallback(async (background = false) => {
    if (!background) setLoading(true);
    try {
      const [pendingRes, archiveRes] = await Promise.all([
        apiClient.get<PendingEvaluationItem[]>("/users/study-evaluations/pending"),
        apiClient.get<PendingEvaluationItem[]>("/users/study-evaluations/exams/archive").catch(() => []),
      ]);
      setEvaluations(pendingRes);
      setExamArchive(archiveRes);
    } catch {
      if (background) return;
      setEvaluations([]);
      onNotify("error", "بارگذاری صف ارزیابی ناموفق بود");
    } finally {
      if (!background) setLoading(false);
    }
  }, [onNotify]);

  useAutoRefresh(() => fetchEvaluations(true), !loading && !isDeciding && !selectedEvaluation && !examTarget && !examResultTarget);

  useEffect(() => {
    void fetchEvaluations();
  }, [fetchEvaluations]);

  const handleDecide = async (decision: "APPROVED" | "REVISION_REQUIRED") => {
    if (!selectedEvaluation) return;
    const apprenticeName = selectedEvaluation.userFullName || selectedEvaluation.user?.fullName || selectedEvaluation.userId;
    const confirmed = await confirm({
      title: decision === "APPROVED" ? "تأیید ارزیابی و ارتقا به کارورز" : "درخواست بازبینی مطالعه",
      message:
        decision === "APPROVED"
          ? `آیا از تأیید ارزیابی «${apprenticeName}» و ارتقای او به کارورز مطمئن هستید؟`
          : `آیا از ارسال درخواست مطالعه و بازبینی مجدد برای «${apprenticeName}» مطمئن هستید؟`,
      variant: decision === "REVISION_REQUIRED" ? "danger" : "default",
    });
    if (!confirmed) return;
    setIsDeciding(true);
    try {
      await apiClient.post(`/users/study-evaluations/${selectedEvaluation.id}/decide`, {
        decision,
        ...(score.trim() ? { score: Number(score) } : {}),
        feedback:
          feedbackNotes.trim() ||
          (decision === "APPROVED"
            ? "صلاحیت علمی و تسلط بر شیوه‌نامه‌ها احراز گردید. ارتقا به کارورز تایید شد."
            : "نیاز به بازبینی و مطالعه عمیق‌تر در بخش تبیین و تجویز."),
      });

      onNotify(
        decision === "APPROVED" ? "success" : "warning",
        decision === "APPROVED" ? "کارآموز تایید و به کارورز ارتقا یافت" : "درخواست بازبینی به کارآموز ابلاغ شد",
        `تصمیم برای متقاضی «${selectedEvaluation.userFullName || selectedEvaluation.user?.fullName || selectedEvaluation.userId}» ثبت شد.`,
      );
      setSelectedEvaluation(null);
      setFeedbackNotes("");
      setScore("");
      await fetchEvaluations();
    } catch (err: unknown) {
      onNotify("error", "خطا در ثبت تصمیم", err instanceof Error ? err.message : "امکان ثبت تصمیم وجود ندارد");
    } finally {
      setIsDeciding(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="فرایند ارزیابی و آزمون کارآموزان"
        subtitle="ارسال آزمون، تصحیح پاسخ‌ها و ارتقای کارآموزان قبول‌شده در آزمون به سطح کارورز."
      />

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={activeTab === "pending" ? "primary" : "secondary"}
          onClick={() => setActiveTab("pending")}
        >
          صف ارزیابی ({evaluations.length})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={activeTab === "archive" ? "primary" : "secondary"}
          onClick={() => setActiveTab("archive")}
        >
          آرشیو آزمون‌های ساخته‌شده ({examArchive.length})
        </Button>
      </div>

      {loading ? (
        <LoadingState message="در حال دریافت درخواست‌های ارزیابی..." />
      ) : activeTab === "archive" ? (
        examArchive.length === 0 ? (
          <EmptyState
            title="هنوز آزمونی در آرشیو ثبت نشده است"
            description="هر آزمونی که مدیران علمی برای کارآموزان ارسال کنند، به‌صورت خودکار در این آرشیو نگهداری می‌شود."
            icon={<CheckCircle2 className="h-8 w-8 text-[#087674]" />}
          />
        ) : (
          <div className="space-y-3">
            {examArchive.map((item) => (
              <Card key={item.id} variant="elevated">
                <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#162F48]">
                        {item.examPayload?.title || "آزمون ارزیابی"}
                      </span>
                      <Badge variant="info" size="sm">
                        {item.examPayload?.questions.length ?? 0} سوال
                      </Badge>
                      {item.examSubmission ? (
                        <Badge variant="success" size="sm">
                          پاسخ داده شده
                          {item.examSubmission.autoScore !== null ? ` · نمره تستی: ${item.examSubmission.autoScore}` : ""}
                        </Badge>
                      ) : (
                        <Badge variant="warning" size="sm">در انتظار پاسخ کارآموز</Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#496479]">
                      <span>کارآموز: {item.userFullName || item.user?.fullName || "-"}</span>
                      <span>·</span>
                      <span>
                        تاریخ ارسال:{" "}
                        {item.examPayload?.sentAt
                          ? new Date(item.examPayload.sentAt).toLocaleDateString("fa-IR")
                          : new Date(item.updatedAt ?? item.createdAt).toLocaleDateString("fa-IR")}
                      </span>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setExamResultTarget(item)}
                  >
                    {item.examSubmission ? "مشاهده سوالات و نتیجه" : "مشاهده سوالات"}
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )
      ) : evaluations.length === 0 ? (
        <EmptyState
          title="درخواست ارزیابی جدیدی در صف نیست"
          description="به محض ثبت درخواست مطالعه توسط کارآموزان منتسب، در این صفحه نمایش داده می‌شود."
          icon={<CheckCircle2 className="h-8 w-8 text-[#087674]" />}
        />
      ) : (
        <div className="space-y-3">
          {evaluations.map((ev) => (
            <Card key={ev.id} variant="elevated">
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <UserCheck className="h-4 w-4 text-[#087674]" />
                    <span className="text-sm font-bold text-[#162F48]">
                      {ev.userFullName || ev.user?.fullName || "کارآموز پژوهشی"}
                    </span>
                    <span className="font-mono text-xs text-[#496479]">
                      {ev.userPhone || ev.user?.phoneNumber || "-"}
                    </span>
                    {ev.examSubmission?.passed === true ? (
                      <Badge variant="success" size="sm">
                        آزمون پاس شد{ev.examSubmission.autoScore !== null ? ` (نمره: ${ev.examSubmission.autoScore})` : ""} · آماده ارتقا
                      </Badge>
                    ) : ev.examSubmission?.passed === false ? (
                      <Badge variant="danger" size="sm">
                        عدم قبولی در آزمون{ev.examSubmission.autoScore !== null ? ` (نمره: ${ev.examSubmission.autoScore})` : ""}
                      </Badge>
                    ) : ev.examSubmission ? (
                      <Badge variant="warning" size="sm">پاسخ ثبت شد · در انتظار تصحیح آزمون</Badge>
                    ) : ev.examPayload ? (
                      <Badge variant="info" size="sm">گام ۲ از ۴: آزمون ارسال شده · منتظر پاسخ کارآموز</Badge>
                    ) : (
                      <Badge variant="warning" size="sm">گام ۱ از ۴: در انتظار ارسال آزمون</Badge>
                    )}
                  </div>

                  <p className="rounded-xl border border-[#087674]/10 bg-[#EAF3FA]/55 p-2.5 text-xs leading-relaxed text-[#162F48]">
                    <strong className="text-[#496479]">یادداشت کارآموز: </strong>
                    {ev.notes || "بدون توضیحات تکمیلی"}
                  </p>

                  <div className="flex items-center gap-3 text-[11px] text-[#496479]">
                    <span className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      تاریخ ثبت: {new Date(ev.createdAt).toLocaleDateString("fa-IR")}
                    </span>
                    <span>·</span>
                    <span>{ev.completedDocuments.length} نسخه در سابقه مطالعه ثبت شده است</span>
                  </div>

                  {ev.completedDocuments.length > 0 && (
                    <ul className="flex flex-wrap gap-2 text-[11px] text-[#496479]">
                      {ev.completedDocuments.map((item) => (
                        <li key={item.versionId} className="rounded-lg border border-[#087674]/15 bg-[#FFFFFF] px-2 py-1">
                          {item.title} · <RecordedAt value={item.readAt} /> · {item.isRequired ? "الزامی" : "مرجع"}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {ev.examPayload && (
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() => setExamResultTarget(ev)}
                    >
                      {ev.examSubmission
                        ? ev.examSubmission.passed === true
                          ? "مشاهده برگه آزمون"
                          : "مشاهده و تصحیح آزمون"
                        : "مشاهده سوالات"}
                    </Button>
                  )}
                  {ev.examSubmission?.passed !== true && (
                    <Button
                      variant={!ev.examPayload || ev.examSubmission?.passed === false ? "primary" : "secondary"}
                      size="md"
                      onClick={() => setExamTarget(ev)}
                    >
                      {ev.examPayload ? "ارسال مجدد آزمون" : "ارسال آزمون"}
                    </Button>
                  )}
                  {ev.examSubmission?.passed === true && (
                    <Button
                      variant="primary"
                      size="md"
                      icon={<Sparkles className="h-4 w-4" />}
                      onClick={() => {
                        setSelectedEvaluation(ev);
                        setFeedbackNotes("");
                        setScore(
                          ev.examSubmission?.autoScore !== null && ev.examSubmission?.autoScore !== undefined
                            ? String(ev.examSubmission.autoScore)
                            : "",
                        );
                      }}
                    >
                      درخواست ارزیابی و ارتقا به کارورز
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {selectedEvaluation && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedEvaluation(null)}
          title={`ارزیابی علمی: ${selectedEvaluation.userFullName || selectedEvaluation.user?.fullName || "کارآموز"}`}
          maxWidth="md"
        >
          <div className="space-y-4 text-right">
            <div className="space-y-1.5 rounded-xl border border-[#087674]/15 bg-[#EAF3FA]/55 p-3 text-xs text-[#162F48]">
              <div>
                <strong>نام کارآموز: </strong>
                {selectedEvaluation.userFullName || selectedEvaluation.user?.fullName || "-"}
              </div>
              <div>
                <strong>شماره تماس: </strong>
                <span className="font-mono">{selectedEvaluation.userPhone || selectedEvaluation.user?.phoneNumber || "-"}</span>
              </div>
              <div>
                <strong>خلاصه یادگیری متقاضی:</strong>
                <p className="mt-1 rounded-lg bg-[#FFFFFF] p-2 leading-relaxed">
                  {selectedEvaluation.notes || "توضیحاتی ثبت نشده است."}
                </p>
              </div>
            </div>

            <label className="block text-sm">نمره کارآموزی (اختیاری)
              <input type="number" min={0} step="any" value={score} onChange={(event) => setScore(event.target.value)}
                className="mt-1 block rounded-xl border border-[#087674]/20 bg-white p-2" />
            </label>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#162F48]">
                بازخورد علمی به پژوهشگر (اختیاری)
              </label>
              <textarea
                dir="rtl"
                rows={3}
                placeholder="توصیه‌های علمی و روش‌شناختی..."
                value={feedbackNotes}
                onChange={(e) => setFeedbackNotes(e.target.value)}
                className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] px-3 py-2 text-xs text-[#162F48] focus:border-[#087674] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#087674]/15 pt-4">
              <Button
                variant="secondary"
                size="md"
                icon={<RotateCcw className="h-4 w-4" />}
                loading={isDeciding}
                onClick={() => void handleDecide("REVISION_REQUIRED")}
              >
                نیازمند مطالعه مجدد
              </Button>
              <Button
                variant="primary"
                size="md"
                icon={<GraduationCap className="h-4 w-4" />}
                loading={isDeciding}
                onClick={() => void handleDecide("APPROVED")}
              >
                تأیید و ارتقا به کارورز
              </Button>
            </div>
          </div>
        </Modal>
      )}

      <SendStudyExamModal
        evaluationId={examTarget?.id ?? null}
        apprenticeName={examTarget?.userFullName || examTarget?.user?.fullName || "کارآموز"}
        archivedExams={examArchive.map((item) => item.examPayload).filter((x): x is StudyExamPayload => Boolean(x))}
        onClose={() => setExamTarget(null)}
        onSent={() => fetchEvaluations(true)}
        onNotify={onNotify}
      />

      <ViewStudyExamResultModal
        open={!!examResultTarget}
        evaluationId={examResultTarget?.id}
        canReview={examResultTarget?.status === "PENDING" && Boolean(examResultTarget?.examSubmission)}
        apprenticeName={examResultTarget?.userFullName || examResultTarget?.user?.fullName || "کارآموز"}
        examPayload={examResultTarget?.examPayload}
        examSubmission={examResultTarget?.examSubmission}
        onClose={() => setExamResultTarget(null)}
        onReviewed={() => fetchEvaluations(true)}
        onNotify={onNotify}
      />
    </div>
  );
};

