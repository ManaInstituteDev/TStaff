import React, { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { BulkApplicantIntakeSchema, CreateApplicantDtoSchema } from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
import { Button } from "../../shared/ui/Button.js";
import { Modal } from "../../shared/ui/Modal.js";
import { useConfirm } from "../../shared/ui/ConfirmDialog.js";

type Notice = (type: "success" | "error" | "info" | "warning", title: string, message?: string) => void;
type Row = { sourceRow: number; fullName: string; validData?: unknown; error?: string; result?: string };

const digits = (value: string) => value.replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit))).replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).trim();
const normalizeHeader = (value: string) => value.trim().toLowerCase().replace(/[\s‌_\-]+/g, "");
const aliases: Record<string, string[]> = {
  fullName: ["نامونامخانوادگی", "نام", "نامو نامخانوادگی", "fullname"],
  nationalId: ["کدملی", "کدملیفرد", "nationalid"],
  phoneNumber: ["شمارههمراه", "تلفنهمراه", "شمارهتلفن", "phonenumber"],
  age: ["سن", "age"],
  province: ["استان", "ناماستان", "province"],
  city: ["شهر", "نامشهر", "city"],
  education: ["تحصیلات", "مقطعتحصیلی", "education"],
  fieldOfStudy: ["رشته", "رشتهتحصیلی", "fieldofstudy"],
  notes: ["توضیحات", "سوابق", "notes"],
};

export const ApplicantBulkImportModal: React.FC<{ isOpen: boolean; onClose: () => void; onNotify: Notice; onComplete: () => void }> = ({ isOpen, onClose, onNotify, onComplete }) => {
  const confirm = useConfirm();
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [filename, setFilename] = useState("");
  const validRows = useMemo(() => rows.filter((row) => row.validData), [rows]);

  const parseFile = async (file?: File) => {
    setRows([]); setFilename(file?.name ?? "");
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { onNotify("error", "فایل بیش از حد بزرگ است", "حداکثر اندازه فایل ۱۰ مگابایت است."); return; }
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", raw: false, sheetRows: 102, cellFormula: false });
      const sheet = workbook.Sheets[workbook.SheetNames[0] ?? ""];
      if (!sheet) throw new Error("فایل صفحه‌ای برای خواندن ندارد");
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "", raw: false });
      if (matrix.length < 2) throw new Error("فایل باید یک سطر عنوان و دست‌کم یک ردیف اطلاعات داشته باشد");
      const headers = (matrix[0] ?? []).map((value) => normalizeHeader(String(value ?? "")));
      const columns = Object.fromEntries(Object.entries(aliases).map(([field, names]) => [field, headers.findIndex((header) => names.includes(header))]));
      const required = ["fullName", "nationalId", "phoneNumber", "age", "province", "education", "fieldOfStudy"];
      const missing = required.filter((field) => (columns as Record<string, number>)[field] < 0);
      if (missing.length) throw new Error(`ستون‌های الزامی یافت نشدند: ${missing.map((field) => ({ fullName: "نام و نام خانوادگی", nationalId: "کد ملی", phoneNumber: "شماره همراه", age: "سن", province: "استان", education: "تحصیلات", fieldOfStudy: "رشته" }[field])).join("، ")}`);
      const provinceRows = await apiClient.get<Array<{ id: string; name: string }>>("/organization/provinces");
      const convert = (value: unknown) => digits(String(value ?? ""));
      const parsed = matrix.slice(1).map((cells, index): Row | null => {
        const get = (field: string) => convert(cells[(columns as Record<string, number>)[field] ?? -1]);
        if (cells.every((cell) => !String(cell ?? "").trim())) return null;
        const provinceValue = get("province");
        const province = provinceRows.find((candidate) => candidate.id === provinceValue || normalizeHeader(candidate.name) === normalizeHeader(provinceValue.replace(/^استان/, "")));
        const nationalId = get("nationalId");
        const phoneNumber = get("phoneNumber");
        const candidate = {
          fullName: get("fullName"), nationalId: nationalId.length === 9 ? `0${nationalId}` : nationalId,
          phoneNumber: phoneNumber.length === 10 && phoneNumber.startsWith("9") ? `0${phoneNumber}` : phoneNumber,
          age: Number(get("age")), provinceId: province?.id ?? provinceValue,
          ...(get("city") ? { city: get("city") } : {}), education: get("education"), fieldOfStudy: get("fieldOfStudy"),
          ...(get("notes") ? { notes: get("notes") } : {}),
        };
        const validation = CreateApplicantDtoSchema.safeParse(candidate);
        return validation.success
          ? { sourceRow: index + 2, fullName: candidate.fullName, validData: validation.data }
          : { sourceRow: index + 2, fullName: candidate.fullName || "—", error: validation.error.issues[0]?.message ?? "اطلاعات نامعتبر است" };
      }).filter((row): row is Row => row !== null);
      if (parsed.length > 100) throw new Error("حداکثر ۱۰۰ ردیف در هر نوبت مجاز است");
      setRows(parsed);
      if (!parsed.length) throw new Error("ردیف اطلاعاتی معتبری در فایل پیدا نشد");
    } catch (error) {
      setRows([]);
      onNotify("error", "خواندن فایل انجام نشد", error instanceof Error ? error.message : "ساختار فایل نامعتبر است");
    }
  };

  const submit = async () => {
    const request = BulkApplicantIntakeSchema.safeParse({ rows: validRows.map(({ validData, sourceRow }) => ({ rowNumber: sourceRow, applicant: validData })) });
    if (!request.success) { onNotify("warning", "ردیفی برای ثبت وجود ندارد"); return; }
    const confirmed = await confirm({
      title: "ثبت گروهی متقاضیان",
      message: `آیا از ثبت ${validRows.length.toLocaleString("fa-IR")} پرونده متقاضی معتبر مطمئن هستید؟`,
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      const result = await apiClient.post<{ results: Array<{ row: number; success: boolean; message: string }>; createdCount: number }>("/applicants/bulk", request.data);
      const bySourceRow = new Map(result.results.map((item) => [item.row, item]));
      setRows((current) => current.map((row) => {
        const item = bySourceRow.get(row.sourceRow);
        return item ? { ...row, result: item.message, error: item.success ? undefined : item.message, validData: item.success ? undefined : row.validData } : row;
      }));
      onNotify(result.createdCount ? "success" : "warning", "ثبت گروهی انجام شد", `${result.createdCount.toLocaleString("fa-IR")} پرونده ثبت شد.`);
      if (result.createdCount) onComplete();
    } catch (error) {
      onNotify("error", "ثبت گروهی انجام نشد", error instanceof Error ? error.message : undefined);
    } finally { setBusy(false); }
  };

  const downloadTemplate = () => {
    const content = "نام و نام خانوادگی,کد ملی,شماره همراه,سن,استان,شهر,تحصیلات,رشته,توضیحات\r\n,,,,,,,,";
    const blob = new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = "قالب-ثبت-گروهی-متقاضیان.csv"; link.click(); URL.revokeObjectURL(url);
  };

  return <Modal isOpen={isOpen} onClose={onClose} title="ثبت گروهی متقاضیان" subtitle="فایل CSV یا Excel را بارگذاری کنید؛ هر بار تا ۱۰۰ ردیف." placement="center">
    <div className="space-y-4 text-right">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[var(--muted)]">استان را با نام وارد کنید. ردیف‌های نامعتبر ثبت نمی‌شوند.</p>
        <Button type="button" variant="secondary" size="sm" onClick={downloadTemplate}>دریافت قالب CSV</Button>
      </div>
      <label className="block rounded-xl border border-dashed border-[var(--line)] p-4 text-sm">
        <span className="mb-2 block font-semibold">انتخاب فایل (CSV، XLS یا XLSX)</span>
        <input type="file" accept=".csv,.xls,.xlsx,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => void parseFile(event.target.files?.[0])} />
        {filename && <span className="mt-2 block text-xs text-[var(--muted)]">{filename}</span>}
      </label>
      {rows.length > 0 && <>
        <p className="text-sm font-semibold">{validRows.length.toLocaleString("fa-IR")} ردیف آمادهٔ ثبت · {rows.filter((row) => row.error).length.toLocaleString("fa-IR")} ردیف نیازمند اصلاح</p>
        <div className="max-h-64 overflow-auto rounded-xl border border-[var(--line)]">
          <table className="w-full text-start text-xs"><thead><tr><th className="p-2">ردیف</th><th className="p-2">نام</th><th className="p-2">نتیجه اعتبارسنجی/ثبت</th></tr></thead>
            <tbody>{rows.map((row) => <tr key={row.sourceRow} className="border-t border-[var(--line)]"><td className="p-2">{row.sourceRow.toLocaleString("fa-IR")}</td><td className="p-2">{row.fullName}</td><td className={`p-2 ${row.error ? "text-red-700" : "text-emerald-700"}`}>{row.error ?? row.result ?? "آمادهٔ ثبت"}</td></tr>)}</tbody>
          </table>
        </div>
      </>}
      <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>بستن</Button><Button type="button" loading={busy} disabled={!validRows.length} onClick={() => void submit()}>ثبت ردیف‌های معتبر</Button></div>
    </div>
  </Modal>;
};
