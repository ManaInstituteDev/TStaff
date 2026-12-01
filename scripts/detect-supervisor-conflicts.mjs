import { PrismaClient } from "@prisma/client";

/**
 * TStaff Data Conflict & Supervisor Multiplicity Audit Tool
 * Checks for legacy data violating the strict single supervisor rule (D-09):
 * 1. Users with multiple scientific supervisors (active or revoked).
 * 2. Research cases with COLLABORATOR_SUPERVISOR.
 * 3. Research cases where supervisor does not match trainee's supervisor.
 */

async function main() {
  console.log("🔍 Running TStaff Supervisor Allocation & Multiplicity Conflict Check (D-09)...");
  const prisma = new PrismaClient();
  let conflictsCount = 0;

  try {
    // 1. Check users with multiple supervisor assignments
    const assignments = await prisma.scientificSupervisorAssignment.findMany({
      orderBy: { assignedAt: "asc" },
    });

    const byUser = new Map();
    for (const a of assignments) {
      if (!byUser.has(a.userId)) {
        byUser.set(a.userId, []);
      }
      byUser.get(a.userId).push(a);
    }

    const multiSupervisorUsers = [];
    for (const [userId, list] of byUser.entries()) {
      if (list.length > 1) {
        multiSupervisorUsers.push({ userId, supervisors: list });
      }
    }

    if (multiSupervisorUsers.length > 0) {
      conflictsCount += multiSupervisorUsers.length;
      console.error(`❌ CONFLICT FOUND: ${multiSupervisorUsers.length} user(s) have multiple supervisor records:`);
      for (const item of multiSupervisorUsers) {
        console.error(`  - User ID: ${item.userId}`);
        for (const s of item.supervisors) {
          console.error(`      Supervisor: ${s.supervisorId}, isPrimary: ${s.isPrimary}, revokedAt: ${s.revokedAt}`);
        }
      }
    } else {
      console.log("✅ Check 1 Passed: No user has multiple scientific supervisor assignments.");
    }

    // 2. Check research cases with COLLABORATOR_SUPERVISOR
    const collaboratorAssignments = await prisma.researchAssignment.findMany({
      where: { role: "COLLABORATOR_SUPERVISOR" },
    });

    if (collaboratorAssignments.length > 0) {
      conflictsCount += collaboratorAssignments.length;
      console.error(`❌ CONFLICT FOUND: ${collaboratorAssignments.length} research assignment(s) have COLLABORATOR_SUPERVISOR role:`);
      for (const ca of collaboratorAssignments) {
        console.error(`  - Case ID: ${ca.researchCaseId}, User ID: ${ca.userId}, Active: ${ca.isActive}`);
      }
    } else {
      console.log("✅ Check 2 Passed: No research cases have COLLABORATOR_SUPERVISOR.");
    }

    // 3. Check research cases where case supervisor does not match researcher's supervisor
    const cases = await prisma.researchCase.findMany({
      where: { researcherId: { not: null } },
      include: {
        assignments: {
          where: { role: "MAIN_SUPERVISOR", isActive: true },
        },
      },
    });

    const mismatchedCases = [];
    for (const c of cases) {
      if (!c.researcherId) continue;
      const userAssignment = await prisma.scientificSupervisorAssignment.findFirst({
        where: { userId: c.researcherId, revokedAt: null },
      });

      if (userAssignment && c.assignments.length > 0) {
        const caseSupervisorId = c.assignments[0].userId;
        if (caseSupervisorId !== userAssignment.supervisorId) {
          mismatchedCases.push({
            caseId: c.id,
            caseCode: c.code,
            researcherId: c.researcherId,
            userSupervisorId: userAssignment.supervisorId,
            caseSupervisorId,
          });
        }
      }
    }

    if (mismatchedCases.length > 0) {
      conflictsCount += mismatchedCases.length;
      console.error(`❌ CONFLICT FOUND: ${mismatchedCases.length} case(s) have supervisor mismatch with researcher:`);
      for (const m of mismatchedCases) {
        console.error(`  - Case ${m.caseCode} (${m.caseId}): Researcher ${m.researcherId} has supervisor ${m.userSupervisorId}, but case has ${m.caseSupervisorId}`);
      }
    } else {
      console.log("✅ Check 3 Passed: All case supervisors match their researcher's assigned supervisor.");
    }

    console.log("------------------------------------------------------------");
    if (conflictsCount === 0) {
      console.log("🎉 All checks PASSED: Data is 100% compatible with strict single supervisor constraint (D-09).");
      process.exit(0);
    } else {
      console.error(`⚠️ TOTAL CONFLICTS: ${conflictsCount}. Please resolve conflicts before applying unique database constraint.`);
      process.exit(1);
    }
  } catch (error) {
    console.error("Error executing supervisor conflict check:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
