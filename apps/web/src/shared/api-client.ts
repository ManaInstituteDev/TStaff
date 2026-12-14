import type { ProblemDetails } from "@tstaff/contracts";
import { isDemoMode } from "../features/demo/demo-mode.js";
import { downloadDemo, requestDemo } from "../features/demo/demo-api.js";

const API_BASE_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:4000/api/v1" : "/api/v1");

export class ApiError extends Error {
  public problem: ProblemDetails;
  constructor(problem: ProblemDetails) {
    super(problem.detail || problem.title || "خطایی رخ داده است");
    this.name = "ApiError";
    this.problem = problem;
  }
}

class ApiClient {
  public setAuth(_token: string | null, _stage: string = "INTERN", _userId: string | null = null) {}

  public getHeaders(): HeadersInit {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (typeof document !== "undefined") {
      const csrf = document.cookie.split(";").map((item) => item.trim()).find((item) => item.startsWith("tstaff_csrf="))?.split("=").slice(1).join("=");
      if (csrf) headers["X-CSRF-Token"] = decodeURIComponent(csrf);
    }
    return headers;
  }

  public async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    if (isDemoMode()) return requestDemo<T>(endpoint, options);

    const url = `${API_BASE_URL}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;
    const mergedHeaders = {
      ...this.getHeaders(),
      ...(options.headers || {}),
    };

    const response = await fetch(url, {
      ...options,
      headers: mergedHeaders,
      credentials: "include",
    });

    if (!response.ok) {
      let problem: ProblemDetails;
      try {
        problem = await response.json();
      } catch {
        problem = {
          type: "https://api.tstaff.ir/problems/http-error",
          title: `خطای سرور (${response.status})`,
          status: response.status,
          code: "HTTP_ERROR",
          detail: response.statusText || "خطا در برقراری ارتباط با سرور",
          traceId: "client-gen",
        };
      }
      throw new ApiError(problem);
    }

    if (response.status === 204) {
      return {} as T;
    }

    return response.json();
  }

  public get<T>(endpoint: string): Promise<T> {
    return this.request<T>(endpoint, { method: "GET" });
  }

  public post<T>(endpoint: string, body?: unknown): Promise<T> {
    return this.request<T>(endpoint, {
      method: "POST",
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  public async upload<T>(endpoint: string, file: File, fields: Record<string, string> = {}): Promise<T> {
    if (isDemoMode()) {
      throw new Error("بارگذاری فایل در نسخه‌ی نمایشیِ استاتیک فعال نیست.");
    }

    const form = new FormData();
    form.append("file", file);
    for (const [name, value] of Object.entries(fields)) form.append(name, value);
    const url = `${API_BASE_URL}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;
    const headers = new Headers(this.getHeaders());
    headers.delete("Content-Type");
    const response = await fetch(url, { method: "POST", headers, body: form, credentials: "include" });
    if (!response.ok) {
      let problem: ProblemDetails;
      try { problem = await response.json(); }
      catch { problem = { type: "https://api.tstaff.ir/problems/http-error", title: `خطای سرور (${response.status})`, status: response.status, code: "HTTP_ERROR", detail: response.statusText || "خطا در برقراری ارتباط با سرور", traceId: "client-gen" }; }
      throw new ApiError(problem);
    }
    return response.json();
  }

  public async fetchFile(
    endpoint: string,
    fallbackName = "",
  ): Promise<{ blob: Blob; filename: string; mimeType: string }> {
    const url = `${API_BASE_URL}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;
    const headers = new Headers(this.getHeaders());
    headers.delete("Content-Type");
    const response = await fetch(url, { headers, credentials: "include" });
    if (!response.ok) throw new Error("دریافت فایل مجاز نیست یا فایل در دسترس نیست");
    const blob = await response.blob();
    const encodedName = response.headers.get("Content-Disposition")?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
    let filename = fallbackName;
    if (!filename && encodedName) {
      try { filename = decodeURIComponent(encodedName); } catch { /* Use the default name below. */ }
    }
    filename ||= "پیوست";
    const mimeType = blob.type || response.headers.get("Content-Type") || "application/octet-stream";
    return { blob, filename, mimeType };
  }

  public async download(endpoint: string, filename: string): Promise<void> {
    if (isDemoMode()) return downloadDemo(endpoint, filename);

    const { blob: file, filename: resolvedName } = await this.fetchFile(endpoint, filename);
    const extensions: Record<string, string> = {
      "application/pdf": ".pdf",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
    };
    const extension = extensions[file.type] ?? "";
    const objectUrl = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = extension && !resolvedName.toLowerCase().endsWith(extension) ? resolvedName + extension : resolvedName;
    link.click();
    URL.revokeObjectURL(objectUrl);
  }

  public put<T>(endpoint: string, body?: unknown): Promise<T> {
    return this.request<T>(endpoint, {
      method: "PUT",
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  public patch<T>(endpoint: string, body?: unknown): Promise<T> {
    return this.request<T>(endpoint, {
      method: "PATCH",
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  public delete<T>(endpoint: string): Promise<T> {
    return this.request<T>(endpoint, { method: "DELETE" });
  }
}

export const apiClient = new ApiClient();
