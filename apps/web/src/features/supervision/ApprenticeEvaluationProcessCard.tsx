import React, { useEffect, useState } from "react";
import type { StudyExamPayload, StudyExamSubmission } from "@tstaff/contracts";
import { CheckCircle2, Clock, Lock, RotateCcw } from "../../shared/icons/index.js";
import { apiClient } from "../../shared/api-client.js";
import { Badge } from "../../shared/ui/Badge.js";
import { Button } from "../../shared/ui/Button.js";
import { Card } from "../../shared/ui/Card.js";
import { SendStudyExamModal, ViewStudyExamResultModal } from "./StudyExamModals.js";

type Notice = (type: "success" | "error" | "info" | "warning", title: string, message?: string) => void;

export interface PendingEvaluationSummary {
  id: string;
  notes?: string | null;
  createdAt: string;
  examPayload?: StudyExamPayload | null;
  examSubmission?: StudyExamSubmission | null;
}

export const ApprenticeEvaluationProcessCard: React.FC<{
  evaluation: PendingEvaluationSummary;
  apprenticeName: string;
  busy: boolean;
  evalScore: string;
  evalFeedback: string;
  onEvalScoreChange: (val: string) => void;
  onEvalFeedbackChange: (val: string) => void;
  onDecide: (decision: "APPROVED" | "REVISION_REQUIRED") => Promise<void>;
  onRefresh: () => Promise<void>;
  onNotify: Notice;
}> = ({
  evaluation,
  apprenticeName,
  busy,
  evalScore,
  evalFeedback,
  onEvalScoreChange,
  onEvalFeedbackChange,
  onDecide,
  onRefresh,
  onNotify,
}) => {
  const [sendModalOpen, setSendModalOpen] = useState(false);
  const [resultModalOpen, setResultModalOpen] = useState(false);
  const [archivedExams, setArchivedExams] = useState<StudyExamPayload[]>([]);

  const exam = evaluation.examPayload ?? null;
  const submission = evaluation.examSubmission ?? null;
  const examPassed = submission?.passed === true;

  useEffect(() => {
    if (examPassed && !evalScore && submission?.autoScore !== null && submission?.autoScore !== undefined) {
      onEvalScoreChange(String(submission.autoScore));
    }
  }, [examPassed, evalScore, onEvalScoreChange, submission?.autoScore]);

  useEffect(() => {
    if (!sendModalOpen) return;
    void apiClient
      .get<Array<{ examPayload?: StudyExamPayload | null }>>("/users/study-evaluations/exams/archive")
      .then((rows) =>
        setArchivedExams(rows.map((r) => r.examPayload).filter((x): x is StudyExamPayload => Boolean(x))),
      )
      .catch(() => setArchivedExams([]));
  }, [sendModalOpen]);

  return (
    <>
      {!examPassed ? (
        <Card variant="elevated" className="space-y-3 border-[#087674]/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#162F48]">فرایند ارزیابی کارآموز</h3>
              <p className="mt-0.5 text-xs text-[#496479]">
                تا پیش از شرکت کارآموز در آزمون و احراز قبولی، درخواست ارتقا به کارورز فعال نمی‌شود.
              </p>
            </div>
            <Badge
              variant={
                !exam
                  ? "warning"
                  : !submission
                    ? "info"
                    : submission.passed === false
                      ? "danger"
                      : "warning"
              }
              size="sm"
            >
              {!exam
                ? "در انتظار ارسال آزمون"
                : !submission
                  ? "در انتظار پاسخ کارآموز"
                  : submission.passed === false
                    ? "عدم قبولی در آزمون"
                    : "در انتظار تصحیح آزمون"}
            </Badge>
          </div>

          {evaluation.notes && (
            <p className="rounded-xl border border-[#087674]/10 bg-[#EAF3FA]/55 p-2.5 text-xs text-[#162F48]">
              <strong className="text-[#496479]">یادداشت کارآموز: </strong>
              {evaluation.notes}
            </p>
          )}

          <ol className="grid gap-2 text-xs sm:grid-cols-4">
            <li className="flex items-center gap-2 rounded-xl border border-[#087674]/25 bg-[#EBF7F2] p-2.5 text-[#0B5D4B]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>۱. درخواست آزمون ثبت شد</span>
            </li>
            <li
              className={`flex items-center gap-2 rounded-xl border p-2.5 ${
                exam
                  ? "border-[#087674]/25 bg-[#EBF7F2] text-[#0B5D4B]"
                  : "border-[#D49B2A]/40 bg-[#FFF8E8] font-bold text-[#7A4B07]"
              }`}
            >
              {exam ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <Clock className="h-4 w-4 shrink-0" />}
              <span>{exam ? "۲. آزمون ارسال شد" : "۲. ارسال آزمون"}</span>
            </li>
            <li
              className={`flex items-center gap-2 rounded-xl border p-2.5 ${
                submission?.passed === false
                  ? "border-[#B43A31]/35 bg-red-50 font-bold text-[#B43A31]"
                  : exam
                    ? "border-[#D49B2A]/40 bg-[#FFF8E8] font-bold text-[#7A4B07]"
                    : "border-[var(--line)] bg-white/70 text-[#496479]"
              }`}
            >
              <Clock className="h-4 w-4 shrink-0" />
              <span>
                {!submission
                  ? "۳. شرکت و قبولی در آزمون"
                  : submission.passed === false
                    ? "۳. مردود در آزمون"
                    : "۳. تصحیح پاسخ‌های آزمون"}
              </span>
            </li>
            <li className="flex items-center gap-2 rounded-xl border border-[var(--line)] bg-white/60 p-2.5 text-[#496479]">
              <Lock className="h-4 w-4 shrink-0" />
              <span>۴. ارتقا به کارورز (قفل)</span>
            </li>
          </ol>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            {exam && (
              <Button type="button" size="sm" variant="secondary" onClick={() => setResultModalOpen(true)}>
                {submission ? "مشاهده پاسخ‌ها و تصحیح آزمون" : "مشاهده سوالات آزمون"}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant={submission && submission.passed !== false ? "secondary" : "primary"}
              onClick={() => setSendModalOpen(true)}
            >
              {exam ? "ارسال مجدد آزمون" : "ارسال آزمون برای کارآموز"}
            </Button>
            {submission?.passed === false && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                icon={<RotateCcw className="h-3.5 w-3.5" />}
                loading={busy}
                onClick={() => void onDecide("REVISION_REQUIRED")}
              >
                نیازمند مطالعه مجدد
              </Button>
            )}
          </div>
        </Card>
      ) : (
        <Card variant="elevated" className="space-y-3 border-[#B43A31]/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#162F48]">
                درخواست ارزیابی مطالعه و ارتقا به کارورز
              </h3>
              <p className="mt-0.5 text-xs text-[#496479]">
                کارآموز آزمون ارزیابی را با موفقیت پاس کرده و آمادهٔ تصمیم نهایی ارتقا به کارورز است.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="success" size="sm">
                آزمون پاس شد{submission?.autoScore !== null ? ` (${submission.autoScore} از ۱۰۰)` : ""}
              </Badge>
              <Badge variant="danger" size="sm">
                نیازمند تصمیم
              </Badge>
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="button" size="sm" variant="secondary" onClick={() => setResultModalOpen(true)}>
              مشاهده برگه و نتیجه آزمون
            </Button>
          </div>

          <label className="block text-sm">
            نمره کارآموزی (اختیاری)
            <input
              type="number"
              min={0}
              step="any"
              value={evalScore}
              onChange={(event) => onEvalScoreChange(event.target.value)}
              className="mt-1 block rounded-xl border border-[#087674]/20 bg-white p-2"
            />
          </label>
          <textarea
            rows={2}
            value={evalFeedback}
            onChange={(e) => onEvalFeedbackChange(e.target.value)}
            placeholder="بازخورد علمی به کارآموز (اختیاری)..."
            className="w-full rounded-xl border border-[#087674]/20 bg-[#FFFFFF] p-2.5 text-sm text-[#162F48]"
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={<RotateCcw className="h-3.5 w-3.5" />}
              loading={busy}
              onClick={() => void onDecide("REVISION_REQUIRED")}
            >
              نیازمند مطالعه مجدد
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={<CheckCircle2 className="h-3.5 w-3.5" />}
              loading={busy}
              onClick={() => void onDecide("APPROVED")}
            >
              تأیید و ارتقا به کارورز
            </Button>
          </div>
        </Card>
      )}

      <SendStudyExamModal
        evaluationId={sendModalOpen ? evaluation.id : null}
        apprenticeName={apprenticeName}
        archivedExams={archivedExams}
        onClose={() => setSendModalOpen(false)}
        onSent={onRefresh}
        onNotify={onNotify}
      />

      <ViewStudyExamResultModal
        open={resultModalOpen}
        evaluationId={evaluation.id}
        canReview={Boolean(submission)}
        apprenticeName={apprenticeName}
        examPayload={exam}
        examSubmission={submission}
        onClose={() => setResultModalOpen(false)}
        onReviewed={onRefresh}
        onNotify={onNotify}
      />
    </>
  );
};
