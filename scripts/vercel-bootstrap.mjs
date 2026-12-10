const { VERCEL_ENV, INITIAL_ADMIN_BOOTSTRAP } = process.env;

if (VERCEL_ENV === "production" && INITIAL_ADMIN_BOOTSTRAP === "true") {
  await import("./bootstrap-release.mjs");
}
