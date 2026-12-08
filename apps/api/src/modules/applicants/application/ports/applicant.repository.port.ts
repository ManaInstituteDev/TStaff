import { Applicant } from "../../domain/applicant.entity.js";

export interface ApplicantFilter {
  provinceId?: string | undefined;
  status?: string | undefined;
  createdById?: string;
}

export interface ApplicantRepositoryPort {
  findById(id: string): Promise<Applicant | null>;
  findByPhoneNumber(phoneNumber: string): Promise<Applicant | null>;
  findByNationalId(nationalId: string): Promise<Applicant | null>;
  findByResumeFileId?(fileId: string): Promise<Applicant | null>;
  save(applicant: Applicant): Promise<void>;
  saveTransition?(next: Applicant, previous: Applicant): Promise<boolean>;
  assignInitialSupervisor?(
    applicantId: string,
    supervisorId: string,
    assignedById: string,
    assignedAt: Date,
  ): Promise<boolean>;
  findPendingAllocationQueue?(): Promise<Applicant[]>;
  findAll(filter?: ApplicantFilter): Promise<Applicant[]>;
}
