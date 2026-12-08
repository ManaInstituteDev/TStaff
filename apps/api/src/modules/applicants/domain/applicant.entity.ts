import {
  InvalidAgeError,
  InvalidApplicantStatusTransitionError,
} from "./applicant-errors.js";

export type ApplicantStatusType =
  | "PENDING"
  | "IN_REVIEW"
  | "APPROVED_PENDING_ASSIGNMENT"
  | "APPROVED"
  | "REJECTED"
  | "ARCHIVED"
  | "REOPEN_REQUESTED";

export interface ApplicantProps {
  id: string;
  fullName: string;
  nationalId: string;
  phoneNumber: string;
  age: number | null;
  provinceId?: string | null | undefined;
  city?: string | null | undefined;
  initialSupervisorId?: string | null | undefined;
  initialSupervisorAssignedById?: string | null | undefined;
  initialSupervisorAssignedAt?: Date | null | undefined;
  createdById?: string | null | undefined;
  educationLevel?: string | null | undefined;
  fieldOfStudy?: string | null | undefined;
  status: ApplicantStatusType;
  notes?: string | null | undefined;
  rejectionReason?: string | null | undefined;
  archivedAt?: Date | null | undefined;
  studyDocumentIds?: readonly string[];
  resumeFileId?: string | null;
  resumeFileName?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export class Applicant {
  private constructor(private readonly props: ApplicantProps) {
    if (props.age !== null && (!Number.isInteger(props.age) || props.age <= 0)) {
      throw new InvalidAgeError(props.age);
    }
  }

  public static create(
    params: Omit<
      ApplicantProps,
      "id" | "status" | "createdAt" | "updatedAt"
    > & { id: string },
  ): Applicant {
    return new Applicant({
      ...params,
      status: "PENDING",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  public static reconstitute(props: ApplicantProps): Applicant {
    return new Applicant(props);
  }

  public get id(): string {
    return this.props.id;
  }

  public get fullName(): string {
    return this.props.fullName;
  }

  public get nationalId(): string {
    return this.props.nationalId;
  }

  public get phoneNumber(): string {
    return this.props.phoneNumber;
  }

  public get age(): number | null {
    return this.props.age;
  }

  public get city(): string | null { return this.props.city ?? null; }

  public get provinceId(): string | null | undefined {
    return this.props.provinceId;
  }

  public get initialSupervisorId(): string | null | undefined {
    return this.props.initialSupervisorId;
  }

  public get initialSupervisorAssignedById(): string | null | undefined {
    return this.props.initialSupervisorAssignedById;
  }
  public get initialSupervisorAssignedAt(): Date | null | undefined {
    return this.props.initialSupervisorAssignedAt;
  }

  public get createdById(): string | null | undefined {
    return this.props.createdById;
  }

  public get educationLevel(): string | null | undefined {
    return this.props.educationLevel;
  }

  public get fieldOfStudy(): string | null | undefined {
    return this.props.fieldOfStudy;
  }

  public get status(): ApplicantStatusType {
    return this.props.status;
  }

  public get notes(): string | null | undefined {
    return this.props.notes;
  }

  public get rejectionReason(): string | null | undefined {
    return this.props.rejectionReason;
  }

  public get archivedAt(): Date | null | undefined {
    return this.props.archivedAt;
  }

  public get createdAt(): Date {
    return this.props.createdAt;
  }

  public get updatedAt(): Date {
    return this.props.updatedAt;
  }

  public attachResume(fileId: string, fileName: string): Applicant {
    return new Applicant({ ...this.props, resumeFileId: fileId, resumeFileName: fileName, updatedAt: new Date() });
  }

  public submitForReview(): Applicant {
    if (
      this.props.status !== "PENDING" &&
      this.props.status !== "REOPEN_REQUESTED"
    ) {
      throw new InvalidApplicantStatusTransitionError(
        this.props.status,
        "IN_REVIEW",
      );
    }
    return new Applicant({
      ...this.props,
      status: "IN_REVIEW",
      updatedAt: new Date(),
    });
  }

  public approve(studyDocumentIds: readonly string[] = []): Applicant {
    if (this.props.status !== "IN_REVIEW") {
      throw new InvalidApplicantStatusTransitionError(
        this.props.status,
        "APPROVED_PENDING_ASSIGNMENT",
      );
    }
    return new Applicant({
      ...this.props,
      status: "APPROVED_PENDING_ASSIGNMENT",
      studyDocumentIds: [...studyDocumentIds],
      rejectionReason: null,
      updatedAt: new Date(),
    });
  }

  public reject(reason: string): Applicant {
    if (this.props.status !== "IN_REVIEW") {
      throw new InvalidApplicantStatusTransitionError(
        this.props.status,
        "REJECTED",
      );
    }
    return new Applicant({
      ...this.props,
      status: "REJECTED",
      rejectionReason: reason,
      archivedAt: new Date(),
      updatedAt: new Date(),
    });
  }

  public requestReopen(reason: string): Applicant {
    if (this.props.status !== "REJECTED") {
      throw new InvalidApplicantStatusTransitionError(
        this.props.status,
        "REOPEN_REQUESTED",
      );
    }
    return new Applicant({
      ...this.props,
      status: "REOPEN_REQUESTED",
      rejectionReason: `درخواست بازگشایی: ${reason}`,
      archivedAt: null,
      updatedAt: new Date(),
    });
  }

  public toJSON(): ApplicantProps {
    return { ...this.props };
  }
}
