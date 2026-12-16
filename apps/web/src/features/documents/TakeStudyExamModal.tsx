import React, { useState } from "react";
import {
  SubmitStudyExamDtoSchema,
  type StudyExamAnswer,
  type StudyExamPayload,
} from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
import { Button } from "../../shared/ui/Button.js";
import { Modal } from "../../shared/ui/Modal.js";

type Notice = (type: "success" | "error" | "info" | "warning", title: string, message?: string) => void;

export const TakeStudyExamModal: React.FC<{
  open: boolean;
  evaluationId: string;
  exam: StudyExamPayload;
  onClose: () => void;
  onSubmitted: () => Promise<void>;
  onNotify: Notice;
}> = ({ open, evaluationId, exam, onClose, onSubmitted, onNotify }) => {
  const [answers, setAnswers] = useState<Record<string, StudyExamAnswer>>({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (submitting) return;
    setError("");
    const list: StudyExamAnswer[] = exam.questions.map((q) => ({
      questionId: q.id,
      ...(answers[q.id]?.selectedOptionIndex !== undefined
        ? { selectedOptionIndex: answers[q.id].selectedOptionIndex }
        : {}),
      ...(answers[q.id]?.textAnswer !== undefined ? { textAnswer: answers[q.id].textAnswer } : {}),
    }));

    const unanswered = exam.questions.find((q) => {
      const a = answers[q.id];
      if (q.type === "MULTIPLE_CHOICE") return a?.selectedOptionIndex === undefined;
      return !a?.textAnswer?.trim();
    });
    if (unanswered) {
      setError("لطفاً به همهٔ سوالات آزمون پاسخ دهید.");
      return;
    }

    const parsed = SubmitStudyExamDtoSchema.safeParse({ answers: list });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || "پاسخ‌های واردشده معتبر نیستند.");
      return;
    }

    setSubmitting(true);
    try {
      await apiClient.post(`/users/study-evaluations/${evaluationId}/exam/submit`, parsed.data);
      onNotify("success", "پاسخ آزمون ثبت شد", "نتیجه آزمون برای مدیر علمی ارسال شد.");
      onClose();
      await onSubmitted();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "ثبت پاسخ آزمون ناموفق بود.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={open} onClose={onClose} title={exam.title} maxWidth="lg">
      <div className="space-y-4">
        {exam.instructions && (
          <p className="rounded-xl border border-[#087674]/15 bg-[#EAF3FA]/60 p-3 text-xs leading-6 text-[#162F48]">
            {exam.instructions}
          </p>
        )}
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">{error}</p>}

        <div className="space-y-3">
          {exam.questions.map((q, idx) => (
            <div key={q.id} className="space-y-2 rounded-xl border border-[#087674]/15 bg-white p-3 text-sm">
              <p className="font-bold text-[#162F48]">
                {idx + 1}. {q.text}
              </p>
              {q.type === "MULTIPLE_CHOICE" ? (
                <div className="space-y-1.5">
                  {(q.options ?? []).map((opt, oIdx) => (
                    <label
                      key={oIdx}
                      className="flex cursor-pointer items-center gap-2 rounded-lg border border-transparent px-2 py-1.5 text-xs hover:bg-[#EAF3FA]/50"
                    >
                      <input
                        type="radio"
                        name={`answer-${q.id}`}
                        checked={answers[q.id]?.selectedOptionIndex === oIdx}
                        onChange={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [q.id]: { questionId: q.id, selectedOptionIndex: oIdx },
                          }))
                        }
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <textarea
                  rows={3}
                  placeholder="پاسخ خود را بنویسید..."
                  value={answers[q.id]?.textAnswer ?? ""}
                  onChange={(e) =>
                    setAnswers((prev) => ({
                      ...prev,
                      [q.id]: { questionId: q.id, textAnswer: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-[#087674]/20 bg-[#F8FBFD] p-2.5 text-xs"
                />
              )}
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2 border-t border-[#087674]/10 pt-3">
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            انصراف
          </Button>
          <Button type="button" variant="primary" loading={submitting} onClick={() => void handleSubmit()}>
            ثبت نهایی پاسخ‌ها
          </Button>
        </div>
      </div>
    </Modal>
  );
};
