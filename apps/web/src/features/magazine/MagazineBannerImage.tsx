import React, { useEffect, useState } from "react";
import { apiClient } from "../../shared/api-client.js";

export const MagazineBannerImage: React.FC<{
  fileId: string | null | undefined;
  alt: string;
  className?: string;
}> = ({ fileId, alt, className = "h-52 w-full object-cover" }) => {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!fileId) {
      setSrc(null);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    void apiClient
      .fetchFile(`/files/${encodeURIComponent(fileId)}/download`)
      .then(({ blob }) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (active) setSrc(null);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fileId]);

  if (!fileId || !src) return null;
  return <img src={src} alt={alt} className={className} />;
};
