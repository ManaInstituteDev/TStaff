import { randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { PrismaClient } from "../packages/database/dist/index.js";

const roles = [
  ["TRACKING_DIRECTOR", "مدیر پیگیری"],
  ["EXECUTIVE_DIRECTOR", "مدیر اجرایی"],
  ["PROVINCIAL_DIRECTOR", "مدیر استانی"],
  ["SCIENTIFIC_SUPERVISOR", "مدیر علمی"],
  ["SUPPORT_DIRECTOR", "مدیر پشتیبانی"],
  ["SYSTEM_ADMIN", "مدیر سامانه"],
  ["INTERN", "کارورز"],
  ["APPRENTICE", "کارآموز"],
];

async function bootstrap() {
  const { DATABASE_URL, INITIAL_ADMIN_PHONE, INITIAL_ADMIN_PASSWORD } = process.env;
  if (!DATABASE_URL || !/^09\d{9}$/.test(INITIAL_ADMIN_PHONE ?? "") ||
      !INITIAL_ADMIN_PASSWORD || INITIAL_ADMIN_PASSWORD.trim().length < 12 ||
      INITIAL_ADMIN_PASSWORD === "TStaff@123") {
    console.error("Set DATABASE_URL, INITIAL_ADMIN_PHONE, and a unique INITIAL_ADMIN_PASSWORD (at least 12 characters).");
    process.exitCode = 1;
    return;
  }

  const salt = randomBytes(16).toString("hex");
  const key = await promisify(scrypt)(INITIAL_ADMIN_PASSWORD, salt, 64);
  const prisma = new PrismaClient();
  try {
    const outcome = await prisma.$transaction(async (tx) => {
      const users = await tx.user.findMany({
        take: 2,
        select: { phoneNumber: true, isActive: true, userRoles: { select: { role: { select: { name: true } } } } },
      });
      if (users.length > 0) {
        const [user] = users;
        return users.length === 1 && user.phoneNumber === INITIAL_ADMIN_PHONE && user.isActive &&
          user.userRoles.length === 1 && user.userRoles[0].role.name === "SYSTEM_ADMIN"
          ? "already-initialized" : "not-empty";
      }

      for (const [name, description] of roles) {
        await tx.role.upsert({ where: { name }, update: {}, create: { name, description } });
      }
      const role = await tx.role.findUniqueOrThrow({ where: { name: "SYSTEM_ADMIN" } });
      await tx.user.create({
        data: {
          phoneNumber: INITIAL_ADMIN_PHONE,
          passwordHash: `${salt}:${key.toString("hex")}`,
          stage: "INTERN",
          profile: { create: { firstName: "مدیر", lastName: "سامانه" } },
          userRoles: { create: { roleId: role.id } },
        },
      });
      return "initialized";
    }, { isolationLevel: "Serializable" });

    if (outcome === "not-empty") {
      console.error("Release bootstrap requires a fresh database. No accounts were changed.");
      process.exitCode = 1;
      return;
    }
    console.log(outcome === "initialized" ? "Initial system admin created." : "Initial system admin already exists.");
  } finally {
    await prisma.$disconnect();
  }
}

bootstrap().catch(() => {
  console.error("Release bootstrap failed. Verify the database connection and migration status before retrying.");
  process.exitCode = 1;
});
