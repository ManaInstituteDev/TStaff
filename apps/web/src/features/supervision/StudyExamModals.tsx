import React, { useState } from "react";
import {
  SendStudyExamDtoSchema,
  type StudyExamPayload,
  type StudyExamQuestion,
  type StudyExamSubmission,
} from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Modal } from "../../shared/ui/Modal.js";
import { useConfirm } from "../../shared/ui/ConfirmDialog.js";

type Notice = (type: "success" | "error" | "info" | "warning", title: string, message?: string) => void;

const createEmptyQuestion = (index: number): StudyExamQuestion => ({
  id: `q-${Date.now()}-${index}`,
  text: "",
  type: "MULTIPLE_CHOICE",
  options: ["", ""],
  correctOptionIndex: 0,
});

export const SendStudyExamModal: React.FC<{
  evaluationId: string | null;
  apprenticeName: string;
  archivedExams?: StudyExamPayload[];
  onClose: () => void;
  onSent: () => Promise<void>;
  onNotify: Notice;
}> = ({ evaluationId, apprenticeName, archivedExams = [], onClose, onSent, onNotify }) => {
  const confirm = useConfirm();
  const [title, setTitle] = useState("آزمون ارزیابی مطالعه شیوه‌نامه‌ها");
  const [instructions, setInstructions] = useState("");
  const [passingScore, setPassingScore] = useState("60");
  const [questions, setQuestions] = useState<StudyExamQuestion[]>([createEmptyQuestion(1)]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const updateQuestion = (idx: number, patch: Partial<StudyExamQuestion>) => {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  };

  const updateOption = (qIdx: number, oIdx: number, value: string) => {
    setQuestions((prev) =>
      prev.map((q, i) =>
        i === qIdx
          ? { ...q, options: (q.options ?? []).map((opt, j) => (j === oIdx ? value : opt)) }
          : q,
      ),
    );
  };

  const handleSubmit = async () => {
    if (!evaluationId || submitting) return;
    setError("");
    const cleanedQuestions: StudyExamQuestion[] = questions.map((q) =>
      q.type === "DESCRIPTIVE"
        ? { id: q.id, text: q.text, type: "DESCRIPTIVE" }
        : {
            id: q.id,
            text: q.text,
            type: "MULTIPLE_CHOICE",
            options: q.options ?? [],
            correctOptionIndex: q.correctOptionIndex ?? 0,
          },
    );
    const parsed = SendStudyExamDtoSchema.safeParse({
      title,
      instructions: instructions.trim() || undefined,
      passingScore: passingScore.trim() ? Number(passingScore) : 60,
      questions: cleanedQuestions,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || "اطلاعات آزمون را بررسی کنید.");
      return;
    }
    const confirmed = await confirm({
      title: "ارسال آزمون برای کارآموز",
      message: `آیا از ارسال آزمون «${parsed.data.title}» برای «${apprenticeName}» مطمئن هستید؟`,
    });
    if (!confirmed) return;
    setSubmitting(true);
    try {
      await apiClient.post(`/users/study-evaluations/${evaluationId}/exam`, parsed.data);
      onNotify("success", "آزمون برای کارآموز ارسال شد", `آزمون «${parsed.data.title}» برای ${apprenticeName} ثبت شد.`);
      onClose();
      await onSent();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "ارسال آزمون ناموفق بود.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={!!evaluationId} onClose={onClose} title={`ارسال آزمون برای ${apprenticeName}`} maxWidth="lg">
      <div className="space-y-4">
        {archivedExams.length > 0 && (
          <label className="block text-xs font-bold text-[#162F48]">
            انتخاب از آرشیو آزمون‌های قبلی (اختیاری)
            <select
              defaultValue=""
              onChange={(e) => {
                const idx = Number(e.target.value);
                const chosen = Number.isInteger(idx) ? archivedExams[idx] : undefined;
                if (!chosen) return;
                setTitle(chosen.title);
                setInstructions(chosen.instructions ?? "");
                setPassingScore(String(chosen.passingScore ?? 60));
                setQuestions(
                  chosen.questions.map((q, i) => ({
                    ...q,
                    id: `q-${Date.now()}-${i + 1}`,
                    ...(q.options ? { options: [...q.options] } : {}),
                  })),
                );
              }}
              className="mt-1 w-full rounded-xl border border-[#087674]/20 bg-[#F8FBFD] px-3 py-2 text-xs font-normal"
            >
              <option value="">-- طراحی آزمون جدید یا انتخاب از آرشیو --</option>
              {archivedExams.map((ex, idx) => (
                <option key={`${ex.sentAt}-${idx}`} value={idx}>
                  {ex.title} ({ex.questions.length} سوال · {new Date(ex.sentAt).toLocaleDateString("fa-IR")})
                </option>
              ))}
            </select>
          </label>
        )}
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">{error}</p>}
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-xs font-bold text-[#162F48] sm:col-span-2">
            عنوان آزمون
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#087674]/20 bg-white px-3 py-2 text-sm font-normal"
            />
          </label>
          <label className="block text-xs font-bold text-[#162F48]">
            حد نصاب قبولی (از ۱۰۰)
            <input
              type="number"
              min={0}
              max={100}
              value={passingScore}
              onChange={(e) => setPassingScore(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#087674]/20 bg-white px-3 py-2 text-sm font-normal"
            />
          </label>
        </div>
        <label className="block text-xs font-bold text-[#162F48]">
          توضیحات یا راهنمای آزمون (اختیاری)
          <textarea
            rows={2}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            className="mt-1 w-full rounded-xl border border-[#087674]/20 bg-white px-3 py-2 text-sm font-normal"
          />
        </label>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#162F48]">سوالات آزمون ({questions.length})</span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setQuestions((prev) => [...prev, createEmptyQuestion(prev.length + 1)])}
            >
              + افزودن سوال
            </Button>
          </div>

          {questions.map((q, qIdx) => (
            <div key={q.id} className="space-y-2.5 rounded-xl border border-[#087674]/15 bg-[#F8FBFD] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#162F48]">سوال {qIdx + 1}</span>
                <div className="flex items-center gap-2">
                  <select
                    value={q.type}
                    onChange={(e) => {
                      const nextType = e.target.value as StudyExamQuestion["type"];
                      updateQuestion(
                        qIdx,
                        nextType === "DESCRIPTIVE"
                          ? { type: "DESCRIPTIVE", options: undefined, correctOptionIndex: undefined }
                          : { type: "MULTIPLE_CHOICE", options: ["", ""], correctOptionIndex: 0 },
                      );
                    }}
                    className="rounded-lg border border-[#087674]/20 bg-white px-2 py-1 text-xs"
                  >
                    <option value="MULTIPLE_CHOICE">تستی (چهارگزینه‌ای)</option>
                    <option value="DESCRIPTIVE">تشریحی</option>
                  </select>
                  {questions.length > 1 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== qIdx))}
                    >
                      حذف
                    </Button>
                  )}
                </div>
              </div>

              <textarea
                rows={2}
                placeholder="متن سوال را وارد کنید..."
                value={q.text}
                onChange={(e) => updateQuestion(qIdx, { text: e.target.value })}
                className="w-full rounded-lg border border-[#087674]/20 bg-white px-3 py-2 text-xs"
              />

              {q.type === "MULTIPLE_CHOICE" && (
                <div className="space-y-2">
                  {(q.options ?? []).map((opt, oIdx) => (
                    <div key={oIdx} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name={`correct-${q.id}`}
                        checked={q.correctOptionIndex === oIdx}
                        onChange={() => updateQuestion(qIdx, { correctOptionIndex: oIdx })}
                        title="گزینه صحیح"
                      />
                      <input
                        value={opt}
                        placeholder={`گزینه ${oIdx + 1}`}
                        onChange={(e) => updateOption(qIdx, oIdx, e.target.value)}
                        className="flex-1 rounded-lg border border-[#087674]/20 bg-white px-2.5 py-1.5 text-xs"
                      />
                      {(q.options?.length ?? 0) > 2 && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            const nextOpts = (q.options ?? []).filter((_, j) => j !== oIdx);
                            const nextCorrect =
                              q.correctOptionIndex !== undefined && q.correctOptionIndex >= nextOpts.length
                                ? 0
                                : q.correctOptionIndex;
                            updateQuestion(qIdx, { options: nextOpts, correctOptionIndex: nextCorrect });
                          }}
                        >
                          ×
                        </Button>
                      )}
                    </div>
                  ))}
                  {(q.options?.length ?? 0) < 6 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => updateQuestion(qIdx, { options: [...(q.options ?? []), ""] })}
                    >
                      + افزودن گزینه
                    </Button>
                  )}
                  <p className="text-[11px] text-[#496479]">دایرهٔ کنار گزینهٔ صحیح را انتخاب کنید.</p>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2 border-t border-[#087674]/10 pt-3">
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            انصراف
          </Button>
          <Button type="button" variant="primary" loading={submitting} onClick={() => void handleSubmit()}>
            ارسال آزمون برای کارآموز
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export const ViewStudyExamResultModal: React.FC<{
  open: boolean;
  evaluationId?: string;
  canReview?: boolean;
  apprenticeName: string;
  examPayload: StudyExamPayload | null | undefined;
  examSubmission: StudyExamSubmission | null | undefined;
  onClose: () => void;
  onReviewed?: () => Promise<void>;
  onNotify?: Notice;
}> = ({
  open,
  evaluationId,
  canReview = false,
  apprenticeName,
  examPayload,
  examSubmission,
  onClose,
  onReviewed,
  onNotify,
}) => {
  const confirm = useConfirm();
  const [reviewScore, setReviewScore] = useState("");
  const [reviewing, setReviewing] = useState(false);

  if (!examPayload) return null;
  const answerMap = new Map((examSubmission?.answers ?? []).map((a) => [a.questionId, a]));
  const threshold = examPayload.passingScore ?? 60;

  const submitReview = async (passed: boolean) => {
    if (!evaluationId || reviewing) return;
    const confirmed = await confirm({
      title: passed ? "ثبت قبولی در آزمون" : "ثبت عدم قبولی در آزمون",
      message: passed
        ? `آیا از ثبت قبولی «${apprenticeName}» در این آزمون مطمئن هستید؟`
        : `آیا از ثبت عدم قبولی «${apprenticeName}» در این آزمون مطمئن هستید؟`,
      variant: passed ? "default" : "danger",
    });
    if (!confirmed) return;
    setReviewing(true);
    try {
      await apiClient.post(`/users/study-evaluations/${evaluationId}/exam/review`, {
        passed,
        ...(reviewScore.trim() ? { score: Number(reviewScore) } : {}),
      });
      onNotify?.(
        passed ? "success" : "warning",
        passed ? "قبولی کارآموز در آزمون ثبت شد" : "عدم قبولی در آزمون ثبت شد",
        passed ? "اکنون بخش درخواست ارزیابی و ارتقا به کارورز فعال شده است." : "می‌توانید آزمون مجدد ارسال کنید.",
      );
      onClose();
      await onReviewed?.();
    } catch (err: unknown) {
      onNotify?.("error", "خطا در ثبت نتیجه آزمون", err instanceof Error ? err.message : undefined);
    } finally {
      setReviewing(false);
    }
  };

  return (
    <Modal isOpen={open} onClose={onClose} title={examSubmission ? `نتیجه آزمون ${apprenticeName}` : `سوالات آزمون: ${examPayload.title}`} maxWidth="lg">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#087674]/15 bg-[#EAF3FA]/60 p-3 text-xs">
          <div>
            <p className="font-bold text-[#162F48]">{examPayload.title}</p>
            <p className="mt-1 text-[#496479]">
              {examSubmission
                ? `زمان ثبت پاسخ: ${new Date(examSubmission.submittedAt).toLocaleString("fa-IR")} · حد نصاب قبولی: ${threshold}`
                : `زمان ارسال آزمون: ${new Date(examPayload.sentAt).toLocaleString("fa-IR")} · حد نصاب قبولی: ${threshold}`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {examSubmission && examSubmission.autoScore !== null && (
              <Badge variant={examSubmission.autoScore >= threshold ? "success" : "warning"} size="md">
                نمره: {examSubmission.autoScore} از ۱۰۰
              </Badge>
            )}
            {examSubmission && (
              <Badge
                variant={
                  examSubmission.passed === true
                    ? "success"
                    : examSubmission.passed === false
                      ? "danger"
                      : "warning"
                }
                size="md"
              >
                {examSubmission.passed === true
                  ? "قبول شده"
                  : examSubmission.passed === false
                    ? "مردود"
                    : "در انتظار تصحیح مدیر علمی"}
              </Badge>
            )}
          </div>
        </div>

        <div className="space-y-3">
          {examPayload.questions.map((q, idx) => {
            const ans = answerMap.get(q.id);
            const isCorrect =
              q.type === "MULTIPLE_CHOICE" &&
              q.correctOptionIndex !== undefined &&
              ans?.selectedOptionIndex === q.correctOptionIndex;
            return (
              <div key={q.id} className="space-y-2 rounded-xl border border-[#087674]/15 bg-white p-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold text-[#162F48]">
                    {idx + 1}. {q.text}
                  </p>
                  {q.type === "MULTIPLE_CHOICE" ? (
                    <Badge variant={isCorrect ? "success" : "danger"} size="sm">
                      {isCorrect ? "صحیح" : "نادرست"}
                    </Badge>
                  ) : (
                    <Badge variant="info" size="sm">تشریحی</Badge>
                  )}
                </div>

                {q.type === "MULTIPLE_CHOICE" ? (
                  <div className="space-y-1 text-[#496479]">
                    <p>
                      پاسخ کارآموز:{" "}
                      <strong className="text-[#162F48]">
                        {ans?.selectedOptionIndex !== undefined && q.options?.[ans.selectedOptionIndex]
                          ? q.options[ans.selectedOptionIndex]
                          : "پاسخ داده نشده"}
                      </strong>
                    </p>
                    {q.correctOptionIndex !== undefined && q.options?.[q.correctOptionIndex] && (
                      <p>
                        پاسخ صحیح: <strong className="text-[#087674]">{q.options[q.correctOptionIndex]}</strong>
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="whitespace-pre-wrap rounded-lg bg-[#F8FBFD] p-2.5 leading-6 text-[#162F48]">
                    {ans?.textAnswer?.trim() || "پاسخی ثبت نشده است."}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {canReview && evaluationId && examSubmission && (
          <div className="space-y-2.5 rounded-xl border border-[#087674]/20 bg-[#F8FBFD] p-3 text-xs">
            <label className="block font-bold text-[#162F48]">
              نمره نهایی آزمون از ۱۰۰ (اختیاری)
              <input
                type="number"
                min={0}
                max={100}
                placeholder={examSubmission.autoScore !== null ? String(examSubmission.autoScore) : "مثلاً 85"}
                value={reviewScore}
                onChange={(e) => setReviewScore(e.target.value)}
                className="mt-1 block w-40 rounded-lg border border-[#087674]/20 bg-white px-2.5 py-1.5 font-normal"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="primary"
                loading={reviewing}
                onClick={() => void submitReview(true)}
              >
                تأیید قبولی در آزمون
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                loading={reviewing}
                onClick={() => void submitReview(false)}
              >
                عدم قبولی در آزمون
              </Button>
            </div>
          </div>
        )}

        <div className="flex justify-end border-t border-[#087674]/10 pt-3">
          <Button type="button" variant="secondary" onClick={onClose}>
            بستن
          </Button>
        </div>
      </div>
    </Modal>
  );
};
