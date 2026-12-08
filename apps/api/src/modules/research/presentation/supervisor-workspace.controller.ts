import { Body, Controller, Get, Inject, Param, Post, Req, UseGuards } from "@nestjs/common";
import { ResearcherScoreDtoSchema } from "@tstaff/contracts";
import { RequireRoles, StageGuard } from "../../../platform/security/stage.guard.js";
import { SupervisorWorkspaceService } from "../application/supervisor-workspace.service.js";

@Controller("scientific-supervisors/me")
@UseGuards(StageGuard)
@RequireRoles("SCIENTIFIC_SUPERVISOR")
export class SupervisorWorkspaceController {
  constructor(@Inject(SupervisorWorkspaceService) private readonly workspace: SupervisorWorkspaceService) {}
  @Get("workspace")
  list(@Req() request: any) { return this.workspace.list(request.user.id, request.user.roles ?? [request.user.role]); }
  @Get("trainees/:userId")
  detail(@Req() request: any, @Param("userId") userId: string) { return this.workspace.detail(request.user.id, userId, true, request.user.roles ?? [request.user.role]); }
  @Post("trainees/:userId/score")
  score(@Req() request: any, @Param("userId") userId: string, @Body() body: unknown) {
    const { score } = ResearcherScoreDtoSchema.parse(body);
    return this.workspace.scoreResearcher(request.user.id, userId, score);
  }
}
