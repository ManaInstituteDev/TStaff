import { randomInt } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { Prisma, PrismaService } from "@tstaff/database";
import {
  provinceNameFromId,
  AccountProfileDetailsSchema,
  type AccountProfileDetails,
  type AccountProfile,
  StudyDocumentSnapshotSchema,
  StudyExamPayloadSchema,
  StudyExamSubmissionSchema,
  type DirectoryUserDto,
  type StudyDocumentSnapshot,
  type StudyExamPayload,
  type StudyExamSubmission,
} from "@tstaff/contracts";
import { User, UserStageType } from "../domain/user.entity.js";
import type {
  UserApplicantDetailsRecord,
  UserRepositoryPort,
  StudyEvaluationRecord,
  SupportTicketRecord,
} from "../application/ports/user.repository.port.js";
import { extractSystemRoles } from "../domain/system-roles.js";
import {
  ApprovedApplicantLifetimeSupervisorConflictError,
  InvalidApprovedApplicantSupervisorError,
} from "../domain/user-errors.js";

const roleDigits: Record<string, string> = {
  APPRENTICE: "1", INTERN: "2", ACTIVIST: "3", SCIENTIFIC_SUPERVISOR: "4", PROVINCIAL_DIRECTOR: "5",
  SUPPORT_DIRECTOR: "6", SYSTEM_ADMIN: "7", TRACKING_DIRECTOR: "8", EXECUTIVE_DIRECTOR: "9",
};
const codeCalendar = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", {
  timeZone: "Asia/Tehran", year: "numeric", month: "2-digit",
});

type StudyEvaluationWithUser = Prisma.ApprenticeEvaluationGetPayload<{
  include: { user: { include: { profile: true } } };
}>;

function mapStudyEvaluation(
  raw: StudyEvaluationWithUser,
): StudyEvaluationRecord {
  const parsedDocuments = StudyDocumentSnapshotSchema.array().safeParse(
    raw.completedDocuments,
  );
  const parsedExamPayload = StudyExamPayloadSchema.safeParse(raw.examPayload);
  const parsedExamSubmission = StudyExamSubmissionSchema.safeParse(raw.examSubmission);
  return {
    id: raw.id,
    userId: raw.userId,
    userFullName: raw.user.profile
      ? `${raw.user.profile.firstName} ${raw.user.profile.lastName}`.trim()
      : undefined,
    userPhone: raw.user.phoneNumber,
    supervisorId: raw.supervisorId,
    status: raw.status,
    notes: raw.notes,
    feedback: raw.feedback,
    score: raw.score,
    completedDocuments: parsedDocuments.success ? parsedDocuments.data : [],
    examPayload: parsedExamPayload.success ? parsedExamPayload.data : null,
    examSubmission: parsedExamSubmission.success ? parsedExamSubmission.data : null,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

@Injectable()
export class PrismaUserRepository implements UserRepositoryPort {
  async isUserInProvincialScope(userId: string, managerId: string): Promise<boolean> {
    const scopes = await this.prisma.provincialScope.findMany({
      where: { managerId, revokedAt: null },
      select: { provinceId: true },
    });
    const provinceIds = scopes.map((s) => s.provinceId);
    const [assignment, scopedUser] = await Promise.all([
      this.prisma.provincialManagerAssignment.findFirst({
        where: { userId, managerId, revokedAt: null },
        select: { id: true },
      }),
      provinceIds.length > 0
        ? this.prisma.user.findFirst({
            where: {
              id: userId,
              applicant: { provinceId: { in: provinceIds } },
            },
            select: { id: true },
          })
        : Promise.resolve(null),
    ]);
    return Boolean(assignment || scopedUser);
  }

  async findProvinceIdByUserId(userId: string): Promise<string | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { applicant: { select: { provinceId: true } } },
    });
    return user?.applicant?.provinceId ?? null;
  }

  async findApplicantDetailsByUserId(
    userId: string,
  ): Promise<UserApplicantDetailsRecord | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        applicant: {
          select: {
            nationalId: true,
            age: true,
            provinceId: true,
            educationLevel: true,
            fieldOfStudy: true,
          },
        },
      },
    });
    if (!user?.applicant) return null;
    const provinceId = user.applicant.provinceId ?? null;
    return {
      nationalId: user.applicant.nationalId ?? null,
      age: user.applicant.age ?? null,
      provinceId,
      provinceName: provinceNameFromId(provinceId),
      education: user.applicant.educationLevel ?? null,
      fieldOfStudy: user.applicant.fieldOfStudy ?? null,
    };
  }

  async findAllDirectoryUsers(): Promise<DirectoryUserDto[]> {
    const rows = await this.prisma.user.findMany({
      include: {
        profile: true,
        userRoles: { include: { role: true } },
        applicant: { select: { provinceId: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((row) => {
      const domainUser = this.toDomain(row).toJSON();
      return {
        id: domainUser.id,
        userCode: domainUser.userCode ?? null,
        fullName: domainUser.fullName ?? "کاربر",
        phoneNumber: domainUser.phoneNumber,
        stage: domainUser.stage,
        role: (domainUser.role ?? domainUser.stage) as DirectoryUserDto["role"],
        roles: (domainUser.roles?.length
          ? domainUser.roles
          : [domainUser.stage]) as DirectoryUserDto["roles"],
        isActive: domainUser.isActive,
        provinceId: row.applicant?.provinceId ?? null,
        createdAt: domainUser.createdAt.toISOString(),
      };
    });
  }
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async createSession(input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void> {
    await this.prisma.userSession.create({ data: input });
  }

  async revokeSession(tokenHash: string): Promise<void> {
    await this.prisma.userSession.deleteMany({ where: { tokenHash } });
  }

  async revokeAllSessionsForUser(userId: string): Promise<void> {
    await this.prisma.userSession.deleteMany({ where: { userId } });
  }

  async getAccountProfile(userId: string): Promise<AccountProfile> {
    const row = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { profile: true, applicant: { select: { nationalId: true, educationLevel: true, city: true } } },
    });
    const details = AccountProfileDetailsSchema.safeParse(row.profile?.accountDetails);
    return {
      reportedNationalId: "", birthDate: "", maritalStatus: "", gender: "", birthPlace: "", landline: "",
      address: "", childrenCount: null, experience: "", skills: "",
      education: row.applicant?.educationLevel ?? "",
      ...(row.applicant?.city ? { city: row.applicant.city } : {}),
      ...(details.success ? details.data : {}),
      firstName: row.profile?.firstName ?? "",
      lastName: row.profile?.lastName ?? "",
      nationalId: row.applicant?.nationalId ?? null,
    };
  }

  async updateAccountProfile(userId: string, details: AccountProfileDetails): Promise<void> {
    const { firstName, lastName } = details;
    const data = { firstName, lastName, accountDetails: details };
    await this.prisma.profile.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  }

  async ensureUserCode(user: User): Promise<User> {
    const data = user.toJSON();
    if (data.userCode) return user;
    const digits = data.phoneNumber.replace(/\D/g, "");
    if (digits.length < 2) return user;
    const date = codeCalendar.formatToParts(data.createdAt);
    const year = date.find(({ type }) => type === "year")!.value.slice(-3).padStart(3, "0");
    const month = date.find(({ type }) => type === "month")!.value.padStart(2, "0");
    const role = roleDigits[data.role ?? ""] ?? roleDigits[data.stage]!;
    const [row] = await this.prisma.$queryRaw<{ code: string | null }[]>`
      SELECT issue_user_code(${user.id}, ${year + month}, ${digits.slice(-2) + role}, ${randomInt(100000)}::integer) AS code
    `;
    return row?.code ? User.reconstitute({
      ...data,
      avatarUrl: user.avatarUrl,
      passwordHash: user.passwordHash,
      initialPasswordEncrypted: user.initialPasswordEncrypted,
      mustChangePassword: user.mustChangePassword,
      userCode: row.code,
    }) : user;
  }

  async findById(id: string): Promise<User | null> {
    const raw = await this.prisma.user.findUnique({
      where: { id },
      include: {
        profile: true,
        userRoles: { include: { role: true } },
      },
    });
    if (!raw) return null;
    return this.toDomain(raw);
  }

  async findByPhoneNumber(phoneNumber: string): Promise<User | null> {
    const raw = await this.prisma.user.findUnique({
      where: { phoneNumber },
      include: {
        profile: true,
        userRoles: { include: { role: true } },
      },
    });
    if (!raw) return null;
    return this.toDomain(raw);
  }

  async findByApplicantId(applicantId: string): Promise<User | null> {
    const raw = await this.prisma.user.findUnique({
      where: { applicantId },
      include: {
        profile: true,
        userRoles: { include: { role: true } },
      },
    });
    if (!raw) return null;
    return this.toDomain(raw);
  }

  async findByApplicantIds(applicantIds: string[]): Promise<User[]> {
    const users = await this.prisma.user.findMany({
      where: { applicantId: { in: applicantIds } },
      include: { profile: true, userRoles: { include: { role: true } } },
    });
    return users.map((user) => this.toDomain(user));
  }

  async findAllManagers(): Promise<User[]> {
    const rawUsers = await this.prisma.user.findMany({
      where: {
        isActive: true,
        userRoles: {
          some: {
            role: {
              name: {
                in: [
                  "TRACKING_DIRECTOR",
                  "EXECUTIVE_DIRECTOR",
                  "PROVINCIAL_DIRECTOR",
                  "SCIENTIFIC_SUPERVISOR",
                  "SUPPORT_DIRECTOR",
                  "SYSTEM_ADMIN",
                ],
              },
            },
          },
        },
      },
      include: {
        profile: true,
        userRoles: { include: { role: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return rawUsers.map((u) => this.toDomain(u));
  }

  async findAllInterns(): Promise<User[]> {
    const rows = await this.prisma.user.findMany({
      where: {
        stage: "INTERN",
        userRoles: {
          none: {
            role: {
              name: {
                in: [
                  "TRACKING_DIRECTOR",
                  "EXECUTIVE_DIRECTOR",
                  "PROVINCIAL_DIRECTOR",
                  "SCIENTIFIC_SUPERVISOR",
                  "SUPPORT_DIRECTOR",
                  "SYSTEM_ADMIN",
                ],
              },
            },
          },
        },
      },
      include: { profile: true, userRoles: { include: { role: true } } },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((row) => this.toDomain(row));
  }

  async grantRole(userId: string, roleName: string): Promise<void> {
    const roleRecord = await this.prisma.role.upsert({
      where: { name: roleName },
      create: { name: roleName },
      update: {},
    });
    await this.prisma.userRole.upsert({
      where: { userId_roleId: { userId, roleId: roleRecord.id } },
      create: { userId, roleId: roleRecord.id },
      update: {},
    });
  }

  async replaceRole(userId: string, roleName: string): Promise<void> {
    await this.prisma.userRole.deleteMany({ where: { userId } });
    const roleRecord = await this.prisma.role.upsert({
      where: { name: roleName },
      create: { name: roleName },
      update: {},
    });
    await this.prisma.userRole.create({
      data: { userId, roleId: roleRecord.id },
    });
  }

  async save(user: User): Promise<void> {
    const data = {
      applicantId: user.applicantId ?? null,
      studyDocumentIds: [...user.studyDocumentIds],
      phoneNumber: user.phoneNumber,
      email: user.email ?? null,
      passwordHash: user.passwordHash ?? null,
      initialPasswordEncrypted: user.initialPasswordEncrypted ?? null,
      mustChangePassword: user.mustChangePassword,
      stage: user.stage as any,
      isActive: user.isActive,
      isMfaEnabled: user.isMfaEnabled,
    };

    const account = await this.prisma.user.upsert({
      where: { id: user.id },
      create: {
        id: user.id,
        ...data,
      },
      update: data,
    });
    if (!account.userCode) {
      await this.ensureUserCode(User.reconstitute({
        ...user.toJSON(), createdAt: account.createdAt,
      }));
    }

    if (user.fullName) {
      const parts = user.fullName.trim().split(" ");
      const firstName = parts[0] || user.fullName;
      const lastName = parts.slice(1).join(" ") || " ";
      await this.prisma.profile.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          firstName,
          lastName,
        },
        update: {
          firstName,
          lastName,
        },
      });
    }

    if (user.role) {
      if (user.role === "APPRENTICE" || user.role === "INTERN") {
        await this.prisma.userRole.deleteMany({
          where: {
            userId: user.id,
            role: { name: { in: ["APPRENTICE", "INTERN"] } },
          },
        });
      }
      const roleRecord = await this.prisma.role.upsert({
        where: { name: user.role },
        create: { name: user.role },
        update: {},
      });
      await this.prisma.userRole.upsert({
        where: {
          userId_roleId: {
            userId: user.id,
            roleId: roleRecord.id,
          },
        },
        create: {
          userId: user.id,
          roleId: roleRecord.id,
        },
        update: {},
      });
    }
  }

  async updateAvatar(userId: string, avatarUrl: string | null): Promise<void> {
    await this.prisma.profile.upsert({
      where: { userId },
      create: { userId, firstName: "", lastName: "", avatarUrl },
      update: { avatarUrl },
    });
  }

  async saveApprovedApplicantWithSupervisor(input: {
    user: User;
    supervisorId: string;
    assignedById: string;
  }): Promise<void> {
    const user = input.user;
    const activeSupervisor = await this.prisma.user.findFirst({
      where: {
        id: input.supervisorId,
        isActive: true,
        userRoles: { some: { role: { name: "SCIENTIFIC_SUPERVISOR" } } },
      },
      select: { id: true },
    });
    if (!activeSupervisor) throw new InvalidApprovedApplicantSupervisorError();
    const role = await this.prisma.role.upsert({
      where: { name: "APPRENTICE" },
      create: { name: "APPRENTICE" },
      update: {},
    });
    const account = await this.prisma.user.upsert({
      where: { id: user.id },
      create: {
        id: user.id,
        applicantId: user.applicantId ?? null,
        studyDocumentIds: [...user.studyDocumentIds],
        phoneNumber: user.phoneNumber,
        email: user.email ?? null,
        passwordHash: user.passwordHash ?? null,
        initialPasswordEncrypted: user.initialPasswordEncrypted ?? null,
        mustChangePassword: user.mustChangePassword,
        stage: user.stage as any,
        isActive: user.isActive,
        isMfaEnabled: user.isMfaEnabled,
      },
      update: {},
    });
    if (!account.userCode) {
      await this.ensureUserCode(User.reconstitute({
        ...user.toJSON(), createdAt: account.createdAt,
      }));
    }
    if (user.fullName) {
      const [firstName, ...rest] = user.fullName.trim().split(" ");
      await this.prisma.profile.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          firstName: firstName || user.fullName,
          lastName: rest.join(" ") || " ",
        },
        update: {},
      });
    }
    await this.prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: role.id } },
      create: { userId: user.id, roleId: role.id },
      update: {},
    });
    const previous = await this.prisma.scientificSupervisorAssignment.findFirst(
      { where: { userId: user.id } },
    );
    if (previous && previous.supervisorId !== input.supervisorId) {
      throw new ApprovedApplicantLifetimeSupervisorConflictError();
    }
    await this.prisma.scientificSupervisorAssignment.upsert({
      where: {
        userId_supervisorId: {
          userId: user.id,
          supervisorId: input.supervisorId,
        },
      },
      create: {
        userId: user.id,
        supervisorId: input.supervisorId,
        assignedById: input.assignedById,
        isPrimary: true,
      },
      update: {
        revokedAt: null,
        assignedById: input.assignedById,
        assignedAt: new Date(),
        isPrimary: true,
      },
    });
  }

  async createStudyEvaluation(
    userId: string,
    notes: string | undefined,
    completedDocuments: StudyDocumentSnapshot[],
  ): Promise<StudyEvaluationRecord> {
    const raw = await this.prisma.apprenticeEvaluation.create({
      data: {
        userId,
        status: "PENDING",
        notes: notes ?? null,
        completedDocuments: completedDocuments as Prisma.InputJsonValue,
      },
      include: {
        user: {
          include: { profile: true },
        },
      },
    });

    return mapStudyEvaluation(raw);
  }

  async getPendingStudyEvaluations(): Promise<StudyEvaluationRecord[]> {
    const list = await this.prisma.apprenticeEvaluation.findMany({
      where: { status: "PENDING" },
      include: {
        user: {
          include: { profile: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return list.map(mapStudyEvaluation);
  }

  async getStudyExamArchive(): Promise<StudyEvaluationRecord[]> {
    const list = await this.prisma.apprenticeEvaluation.findMany({
      where: {
        NOT: {
          examPayload: { equals: Prisma.DbNull },
        },
      },
      include: {
        user: {
          include: { profile: true },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    return list.map(mapStudyEvaluation).filter((item) => Boolean(item.examPayload));
  }

  async getStudyEvaluationByUserId(
    userId: string,
  ): Promise<StudyEvaluationRecord | null> {
    const raw = await this.prisma.apprenticeEvaluation.findFirst({
      where: { userId },
      include: {
        user: {
          include: { profile: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    if (!raw) return null;

    return mapStudyEvaluation(raw);
  }

  async getStudyEvaluationById(
    id: string,
  ): Promise<StudyEvaluationRecord | null> {
    const raw = await this.prisma.apprenticeEvaluation.findUnique({
      where: { id },
      include: {
        user: {
          include: { profile: true },
        },
      },
    });
    if (!raw) return null;
    return mapStudyEvaluation(raw);
  }

  async assignStudyExam(
    id: string,
    supervisorId: string,
    examPayload: StudyExamPayload,
  ): Promise<StudyEvaluationRecord> {
    const raw = await this.prisma.apprenticeEvaluation.update({
      where: { id },
      data: {
        supervisorId,
        examPayload: examPayload as unknown as Prisma.InputJsonValue,
        examSubmission: null as unknown as Prisma.InputJsonValue,
      },
      include: {
        user: {
          include: { profile: true },
        },
      },
    });
    return mapStudyEvaluation(raw);
  }

  async submitStudyExam(
    id: string,
    examSubmission: StudyExamSubmission,
  ): Promise<StudyEvaluationRecord> {
    const raw = await this.prisma.apprenticeEvaluation.update({
      where: { id },
      data: {
        examSubmission: examSubmission as unknown as Prisma.InputJsonValue,
      },
      include: {
        user: {
          include: { profile: true },
        },
      },
    });
    return mapStudyEvaluation(raw);
  }

  async decideStudyEvaluation(
    id: string,
    supervisorId: string,
    decision: "APPROVED" | "REVISION_REQUIRED",
    feedback: string,
    score?: number,
  ): Promise<StudyEvaluationRecord> {
    const raw = await this.prisma.apprenticeEvaluation.update({
      where: { id },
      data: {
        supervisorId,
        status: decision,
        feedback,
        ...(score !== undefined ? { score } : {}),
      },
      include: {
        user: {
          include: { profile: true },
        },
      },
    });

    return mapStudyEvaluation(raw);
  }

  async createSupportTicket(
    userId: string,
    subject: string,
    description: string,
  ): Promise<SupportTicketRecord> {
    const raw = await this.prisma.supportTicket.create({
      data: {
        userId,
        subject,
        description,
        status: "OPEN",
      },
      include: {
        user: {
          include: { profile: true },
        },
      },
    });

    return {
      id: raw.id,
      userId: raw.userId,
      userFullName: raw.user.profile
        ? `${raw.user.profile.firstName} ${raw.user.profile.lastName}`.trim()
        : undefined,
      userPhone: raw.user.phoneNumber,
      subject: raw.subject,
      description: raw.description,
      status: raw.status,
      response: raw.response,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    };
  }

  async getAllSupportTickets(): Promise<SupportTicketRecord[]> {
    const list = await this.prisma.supportTicket.findMany({
      include: {
        user: {
          include: { profile: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return list.map((raw) => ({
      id: raw.id,
      userId: raw.userId,
      userFullName: raw.user.profile
        ? `${raw.user.profile.firstName} ${raw.user.profile.lastName}`.trim()
        : undefined,
      userPhone: raw.user.phoneNumber,
      subject: raw.subject,
      description: raw.description,
      status: raw.status,
      response: raw.response,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    }));
  }

  async resolveSupportTicket(
    id: string,
    response: string,
    status: "RESOLVED" | "CLOSED",
  ): Promise<SupportTicketRecord> {
    const raw = await this.prisma.supportTicket.update({
      where: { id },
      data: {
        response,
        status,
      },
      include: {
        user: {
          include: { profile: true },
        },
      },
    });

    return {
      id: raw.id,
      userId: raw.userId,
      userFullName: raw.user.profile
        ? `${raw.user.profile.firstName} ${raw.user.profile.lastName}`.trim()
        : undefined,
      userPhone: raw.user.phoneNumber,
      subject: raw.subject,
      description: raw.description,
      status: raw.status,
      response: raw.response,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    };
  }

  private toDomain(raw: any): User {
    const fullName = raw.profile
      ? `${raw.profile.firstName} ${raw.profile.lastName}`.trim()
      : null;
    const roles: string[] = (raw.userRoles ?? [])
      .map((entry: { role?: { name?: string } }) => entry.role?.name)
      .filter((name: string | undefined): name is string => !!name);
    const authorizedRoles = extractSystemRoles(roles);
    const role = authorizedRoles[0] ?? null;

    return User.reconstitute({
      id: raw.id,
      userCode: raw.userCode,
      applicantId: raw.applicantId,
      studyDocumentIds: raw.studyDocumentIds,
      phoneNumber: raw.phoneNumber,
      email: raw.email,
      passwordHash: raw.passwordHash,
      initialPasswordEncrypted: raw.initialPasswordEncrypted,
      mustChangePassword: raw.mustChangePassword,
      stage: raw.stage as UserStageType,
      isActive: raw.isActive,
      isMfaEnabled: raw.isMfaEnabled,
      fullName,
      avatarUrl: raw.profile?.avatarUrl ?? null,
      role,
      roles: authorizedRoles,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    });
  }
}
