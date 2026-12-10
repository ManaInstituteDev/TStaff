const { VERCEL_ENV, INITIAL_ADMIN_PHONE, INITIAL_ADMIN_PASSWORD } = process.env;

if (VERCEL_ENV === "production" && (INITIAL_ADMIN_PHONE || INITIAL_ADMIN_PASSWORD)) {
  await import("./bootstrap-release.mjs");
}
