import { useEffect, useState } from "react";
import type { PublishedLibraryDocumentDto } from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";

export function StudyDocumentSelection({ selected, onChange }: {
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const [documents, setDocuments] = useState<PublishedLibraryDocumentDto[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void apiClient.get<PublishedLibraryDocumentDto[]>("/documents").then(
      (items) => { if (active) setDocuments(items); },
      () => { if (active) setError(true); },
    );
    return () => { active = false; };
  }, [attempt]);

  return (
    <fieldset className="space-y-2 rounded-xl border p-3 text-sm">
      <legend className="px-1 font-bold">منابع مطالعهٔ اولیه</legend>
      {error ? <button type="button" className="underline" onClick={() => {
        setError(false);
        setAttempt((value) => value + 1);
      }}>دریافت منابع ناموفق بود. تلاش مجدد</button> : !documents ? (
        <p role="status">در حال دریافت اسناد کتابخانه…</p>
      ) : documents.length === 0 ? <p>سند منتشرشده‌ای در کتابخانه موجود نیست.</p> : (
        <>
          <p>حداقل یک سند برای این کارآموز انتخاب کنید.</p>
          <div className="max-h-44 space-y-2 overflow-y-auto">
            {documents.map(({ id, currentVersion }) => (
              <label key={id} className="flex items-start gap-2">
                <input type="checkbox" checked={selected.includes(id)} onChange={(event) =>
                  onChange(event.target.checked ? [...selected, id] : selected.filter((item) => item !== id))
                } />
                {currentVersion.title}
              </label>
            ))}
          </div>
        </>
      )}
    </fieldset>
  );
}
