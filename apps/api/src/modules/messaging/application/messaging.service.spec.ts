import { describe, it, expect, beforeEach, vi } from "vitest";
import { MessagingService } from "./messaging.service.js";
import { ProvincialMessagingPolicy } from "./provincial-messaging.policy.js";
import { Conversation } from "../domain/conversation.entity.js";
import { Message } from "../domain/message.entity.js";
import {
  ConversationNotFoundError,
  MessageUnauthorizedError,
  GroupChatNotAllowedError,
  InvalidConversationParticipantsError,
} from "../domain/messaging-errors.js";
import type { MessagingRepositoryPort } from "./ports/messaging.repository.port.js";

class InMemoryMessagingRepository implements MessagingRepositoryPort {
  private conversations = new Map<string, Conversation>();
  private messages = new Map<string, Message>();

  async saveConversation(conversation: Conversation): Promise<void> {
    this.conversations.set(conversation.id, conversation);
  }

  async findConversationById(id: string): Promise<Conversation | null> {
    return this.conversations.get(id) || null;
  }

  async findDirectConversation(
    userA: string,
    userB: string,
  ): Promise<Conversation | null> {
    for (const conv of this.conversations.values()) {
      if (
        conv.participantIds.includes(userA) &&
        conv.participantIds.includes(userB) &&
        conv.participantIds.length === 2
      ) {
        return conv;
      }
    }
    return null;
  }

  async findConversationsByUserId(userId: string): Promise<Conversation[]> {
    return Array.from(this.conversations.values()).filter((c) =>
      c.hasParticipant(userId),
    );
  }

  async findMessageById(id: string): Promise<Message | null> {
    return this.messages.get(id) ?? null;
  }

  async saveMessage(message: Message): Promise<void> {
    this.messages.set(message.id, message);
  }

  async findMessagesByConversationId(
    conversationId: string,
    limit = 100,
  ): Promise<Message[]> {
    return Array.from(this.messages.values())
      .filter((m) => m.conversationId === conversationId)
      .slice(0, limit);
  }
}

describe("MessagingService & 1:1 Direct Chat Constraints (FR-024, FR-030, AT-10, BR-16)", () => {
  let repo: InMemoryMessagingRepository;
  let service: MessagingService;
  const userA = "11111111-1111-1111-1111-111111111111";
  const userB = "22222222-2222-2222-2222-222222222222";
  const userC = "33333333-3333-3333-3333-333333333333";

  beforeEach(() => {
    repo = new InMemoryMessagingRepository();
    service = new MessagingService(repo);
  });

  it("creates a direct 1:1 conversation between trainee and supervisor", async () => {
    const conv = await service.createOrGetDirectConversation(
      userA,
      userB,
      "DIRECT_SUPERVISOR_TRAINEE",
    );

    expect(conv.id).toBeDefined();
    expect(conv.participantIds).toHaveLength(2);
    expect(conv.hasParticipant(userA)).toBe(true);
    expect(conv.hasParticipant(userB)).toBe(true);

    // Reusing create returns existing conversation
    const existing = await service.createOrGetDirectConversation(userA, userB);
    expect(existing.id).toBe(conv.id);
  });

  it("rejects conversation with self", async () => {
    await expect(
      service.createOrGetDirectConversation(userA, userA),
    ).rejects.toThrow(InvalidConversationParticipantsError);
  });

  it("rejects group chat attempt (more than 2 participants) with GroupChatNotAllowedError (BR-16)", () => {
    expect(() =>
      Conversation.create({
        participantIds: [userA, userB, userC],
      }),
    ).toThrow(GroupChatNotAllowedError);
  });

  it("sends message and updates conversation updatedAt", async () => {
    const conv = await service.createOrGetDirectConversation(userA, userB);

    const message = await service.sendMessage(conv.id, userA, {
      content: "سلام، منبع اول بررسی شد.",
    });

    expect(message.id).toBeDefined();
    expect(message.content).toBe("سلام، منبع اول بررسی شد.");

    const history = await service.getConversationMessages(conv.id, userB);
    expect(history).toHaveLength(1);
    expect(history[0]?.content).toBe("سلام، منبع اول بررسی شد.");
  });

  it("notifies only the other participant without copying the message (FR-030, FR-060, AT-10, AT-32)", async () => {
    const createNotification = vi.fn(async () => {});
    service = new MessagingService(repo, undefined, undefined, undefined, undefined, undefined, undefined, { createNotification } as never);
    const conversation = await service.createOrGetDirectConversation(userA, userB);
    await expect(service.sendMessage(conversation.id, userC, { content: "outside" })).rejects.toThrow(MessageUnauthorizedError);
    expect(createNotification).not.toHaveBeenCalled();
    await service.sendMessage(conversation.id, userA, { content: "private-message-text" });
    expect(createNotification).toHaveBeenCalledTimes(1);
    expect(createNotification).toHaveBeenCalledWith(expect.objectContaining({ userId: userB, type: "PRIVATE_MESSAGE", isCritical: false }));
    expect(JSON.stringify(createNotification.mock.calls)).not.toContain("private-message-text");
  });

  it("blocks non-participant user C from sending message or reading history", async () => {
    const conv = await service.createOrGetDirectConversation(userA, userB);

    await expect(
      service.sendMessage(conv.id, userC, { content: "پیام غیرمجاز" }),
    ).rejects.toThrow(MessageUnauthorizedError);

    await expect(
      service.getConversationMessages(conv.id, userC),
    ).rejects.toThrow(MessageUnauthorizedError);
  });

  it("restricts a message attachment to its participants and validates the sender's file (FR-030, AT-10)", async () => {
    const files = {
      assertReadyForUse: vi.fn(async () => {}),
      getReadyFileForLibrary: vi.fn(async () => ({ name: "test.png" })),
    };
    service = new MessagingService(repo, undefined, undefined, undefined, undefined, undefined, files as never);
    const conversation = await service.createOrGetDirectConversation(userA, userB);
    const attachmentId = crypto.randomUUID();
    const message = await service.sendMessage(conversation.id, userA, { content: "", attachmentId });
    expect(files.assertReadyForUse).toHaveBeenCalledWith(attachmentId, userA, "message");
    await expect(service.getAttachment(conversation.id, message.id, userC)).rejects.toThrow(MessageUnauthorizedError);
    expect(files.getReadyFileForLibrary).not.toHaveBeenCalled();
    await expect(service.getAttachment(conversation.id, message.id, userB)).resolves.toMatchObject({ name: "test.png" });
  });

  it("only permits the registering provincial director and approved members or tracking/support staff (AT-10)", async () => {
    const supportId = "44444444-4444-4444-8444-444444444444";
    const trackingId = "55555555-5555-4555-8555-555555555555";
    const otherProvincialId = "66666666-6666-4666-8666-666666666666";
    const users: Record<string, { id: string; roles: string[]; applicantId?: string }> = {
      [userA]: { id: userA, roles: ["PROVINCIAL_DIRECTOR"] },
      [otherProvincialId]: { id: otherProvincialId, roles: ["PROVINCIAL_DIRECTOR"] },
      [userB]: { id: userB, roles: ["APPRENTICE"], applicantId: "own" },
      [userC]: { id: userC, roles: ["APPRENTICE"], applicantId: "other" },
      [supportId]: { id: supportId, roles: ["SUPPORT_DIRECTOR"] },
      [trackingId]: { id: trackingId, roles: ["TRACKING_DIRECTOR"] },
    };
    const identity = {
      getById: vi.fn(async (id: string) => ({
        toJSON: () => ({ ...users[id], isActive: true }),
      })),
      getUsersByApplicantIds: vi.fn(async (ids: string[]) => ids.includes("own") ? [{ id: userB, isActive: true }] : []),
    };
    const applicants = {
      getById: vi.fn(async (id: string) => ({
        id,
        createdById: id === "own" ? userA : "another-director",
        status: "APPROVED",
        provinceId: "same-province",
      })),
    };
    const scope = {
      canRead: vi.fn(async (managerId, applicant) => managerId === applicant.createdById),
      list: vi.fn().mockResolvedValue([{ id: "own", createdById: userA, status: "APPROVED" }]),
    };
    let currentManagerId = userA;
    const policy = new ProvincialMessagingPolicy(identity as never, applicants, scope, undefined, {
      getProvincialManagerAssignment: vi.fn(async (id: string) =>
        id === userB ? { managerId: currentManagerId } as never : null,
      ),
    });
    await expect(
      policy.contactIds(userA, [
        { id: userB, roles: ["APPRENTICE"] },
        { id: userC, roles: ["APPRENTICE"] },
      ] as never, new Set()),
    ).resolves.toEqual(new Set([userB]));
    const unauthorized = await service.createOrGetDirectConversation(userA, userC);
    const provincialService = new MessagingService(repo, undefined, undefined, undefined, undefined, policy);

    // FR-024 / AT-10: old threads cannot bypass the current trainee policy.
    const peerThread = await service.createOrGetDirectConversation(userB, userC);
    await expect(provincialService.getConversationMessages(peerThread.id, userB)).rejects.toThrow(MessageUnauthorizedError);
    await expect(provincialService.createOrGetDirectConversation(userB, trackingId)).rejects.toThrow(MessageUnauthorizedError);

    await expect(provincialService.createOrGetDirectConversation(userA, userC)).rejects.toThrow(MessageUnauthorizedError);
    await expect(provincialService.getConversationMessages(unauthorized.id, userC)).rejects.toThrow(MessageUnauthorizedError);
    await expect(provincialService.getConversationById(unauthorized.id, userA)).rejects.toThrow(MessageUnauthorizedError);
    await expect(provincialService.sendMessage(unauthorized.id, userA, { content: "پیام غیرمجاز" })).rejects.toThrow(MessageUnauthorizedError);
    await expect(provincialService.getUserConversations(userA)).resolves.toHaveLength(0);

    for (const peer of [userB, supportId, trackingId]) {
      const thread = await provincialService.createOrGetDirectConversation(userA, peer);
      await provincialService.sendMessage(thread.id, peer, { content: "سلام، پیام دریافت شد." });
      await expect(provincialService.getConversationMessages(thread.id, userA)).resolves.toHaveLength(1);
    }
    currentManagerId = otherProvincialId;
    await expect(
      policy.contactIds(userA, [{ id: userB, roles: ["APPRENTICE"] }] as never, new Set()),
    ).resolves.toEqual(new Set());
    await expect(
      provincialService.createOrGetDirectConversation(userA, userB),
    ).rejects.toThrow(MessageUnauthorizedError);
    await expect(
      provincialService.createOrGetDirectConversation(userC, userA),
    ).rejects.toThrow(MessageUnauthorizedError);
  });
});

