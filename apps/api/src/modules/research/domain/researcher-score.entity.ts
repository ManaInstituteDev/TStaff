export type ResearcherScoreLevel = "LEVEL_1" | "LEVEL_2" | "LEVEL_3" | "LEVEL_4";

export class ResearcherScore {
  private constructor(
    public readonly userId: string,
    public readonly supervisorId: string,
    public readonly score: number,
    public readonly updatedAt: Date,
  ) {
    if (!Number.isFinite(score) || score < 0 || score > 20) {
      throw new RangeError("Researcher score must be between 0 and 20");
    }
  }

  static create(userId: string, supervisorId: string, score: number, updatedAt = new Date()) {
    return new ResearcherScore(userId, supervisorId, score, updatedAt);
  }

  get level(): ResearcherScoreLevel {
    if (this.score < 5) return "LEVEL_1";
    if (this.score < 10) return "LEVEL_2";
    if (this.score < 15) return "LEVEL_3";
    return "LEVEL_4";
  }
}
