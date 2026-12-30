import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useConversations } from '@/features/ai/logic/useConversations';
import { buildProviderMessages } from '@/features/ai/logic/promptBuilder';
import { expiredAttachmentNotice, type Attachment } from '@/features/ai/logic/attachmentTypes';
import { DEFAULT_AI_SETTINGS, type ChatMessage } from '@/features/ai/logic/aiTypes';

// M1 integration certification, narrowed to a real, precise boundary — see PHASE_9_LEDGER.md
// for why a full render(<AiAssistantPage />) test (1254 lines; ~15 interdependent hooks for
// daily limits, speech-to-text, image generation, onboarding, multi-provider routing) was not
// attempted this round. `buildProviderMessages` is the REAL function AiAssistantPage.tsx calls,
// via runGenerationLoop/sendWithFailover, to construct the literal payload sent to a provider
// for every one of Send / Retry / Edit+Regenerate / Continue — those four actions all converge
// on rebuilding this same array from the conversation's current messages, so proving this
// function does the right thing after a real reload is equivalent to proving all four of them
// would. What it does NOT cover: the actual button click handlers, the UI's expired-attachment
// toast/notice rendering, or routing/fallback across providers — those remain real gaps, named
// honestly rather than implied as covered.

function imageAttachment(overrides: Partial<Attachment> = {}): Attachment {
  return {
    id: 'att-img',
    name: 'photo.png',
    size: 1024,
    type: 'image/png',
    status: 'ready',
    dataUrl: 'data:image/png;base64,AAAA',
    previewUrl: 'blob:http://localhost/fake-preview',
    ...overrides,
  };
}

function textAttachment(overrides: Partial<Attachment> = {}): Attachment {
  return {
    id: 'att-txt',
    name: 'notes.txt',
    size: 256,
    type: 'text/plain',
    status: 'ready',
    text: 'The quarterly report is attached for review.',
    ...overrides,
  };
}

function scannedPdfAttachment(overrides: Partial<Attachment> = {}): Attachment {
  return {
    id: 'att-scan',
    name: 'scan.pdf',
    size: 2048,
    type: 'application/pdf',
    status: 'ready',
    pageImages: ['data:image/jpeg;base64,BBBB', 'data:image/jpeg;base64,CCCC'],
    hadRasterizedPages: true,
    ...overrides,
  };
}

describe('M1 — the real outgoing provider payload after a reload (Retry / Edit+Regenerate / Continue all rebuild this)', () => {
  it('Scenario 1/2/3: a reloaded image attachment is never resent, and the honest notice matches', () => {
    // Session 1: real conversation, real appendMessage, real image attachment with real bytes.
    const { result: session1 } = renderHook(() => useConversations('gemini'));
    let conversationId = '';
    act(() => { conversationId = session1.current.createConversation('general'); });
    act(() => session1.current.appendMessage(conversationId, {
      id: 'msg-1', role: 'user', content: 'what is in this photo?',
      createdAt: new Date().toISOString(), attachments: [imageAttachment()],
    }));

    // Same session, before any reload: this is what Send would actually transmit right now.
    const liveMessages = session1.current.conversations.find((c) => c.id === conversationId)!.messages;
    const livePayload = buildProviderMessages(liveMessages, DEFAULT_AI_SETTINGS);
    const liveUserMsg = livePayload.find((m) => m.role === 'user')!;
    expect(liveUserMsg.images).toEqual(['data:image/png;base64,AAAA']);

    // "Reload": a brand-new hook instance reading the same real localStorage — not the same
    // in-memory session1 state. This is what Retry/Edit+Regenerate/Continue would all see if
    // triggered after an actual page reload.
    const { result: session2 } = renderHook(() => useConversations('gemini'));
    const reloadedMessages = session2.current.conversations.find((c) => c.id === conversationId)!.messages;
    const reloadedPayload = buildProviderMessages(reloadedMessages, DEFAULT_AI_SETTINGS);
    const reloadedUserMsg = reloadedPayload.find((m) => m.role === 'user')!;

    // The actual invariant M1 is about: the request sent on retry must not pretend the image
    // is still there. No `images` field at all (not an empty array either — collectImageDataUrls
    // simply contributes nothing once dataUrl is gone).
    expect(reloadedUserMsg.images).toBeUndefined();
    // The UI-facing notice (what a human sees) agrees with the wire payload (what the provider
    // actually receives) — both derived from the same post-reload attachment shape.
    expect(expiredAttachmentNotice(reloadedMessages[0].attachments)).toMatch(/image.*no longer available/i);
    // The user's own text is untouched either way — retrying never silently drops the question.
    expect(reloadedUserMsg.content).toContain('what is in this photo?');
  });

  it('Scenario 3: Continue (an existing assistant reply, now continued after reload) does not resurrect the original image either', () => {
    const { result: session1 } = renderHook(() => useConversations('gemini'));
    let conversationId = '';
    act(() => { conversationId = session1.current.createConversation('general'); });
    act(() => session1.current.appendMessage(conversationId, {
      id: 'msg-1', role: 'user', content: 'describe this image in detail',
      createdAt: new Date().toISOString(), attachments: [imageAttachment()],
    }));
    act(() => session1.current.appendMessage(conversationId, {
      id: 'msg-2', role: 'assistant', content: 'The image shows a mountain landscape at sunrise with',
      createdAt: new Date().toISOString(), finishReason: 'length',
    } as ChatMessage));

    const { result: session2 } = renderHook(() => useConversations('gemini'));
    const reloadedMessages = session2.current.conversations.find((c) => c.id === conversationId)!.messages;
    // Continue rebuilds the same provider payload from the full (now two-message) history.
    const payload = buildProviderMessages(reloadedMessages, DEFAULT_AI_SETTINGS);
    const userMsg = payload.find((m) => m.role === 'user')!;
    expect(userMsg.images).toBeUndefined();
    const assistantMsg = payload.find((m) => m.role === 'assistant')!;
    expect(assistantMsg.content).toContain('mountain landscape at sunrise');
  });

  it('Scenario 4: a text-extracted attachment survives reload and is still sent as real text, with no false expired-image notice', () => {
    const { result: session1 } = renderHook(() => useConversations('gemini'));
    let conversationId = '';
    act(() => { conversationId = session1.current.createConversation('general'); });
    act(() => session1.current.appendMessage(conversationId, {
      id: 'msg-1', role: 'user', content: 'summarize this',
      createdAt: new Date().toISOString(), attachments: [textAttachment()],
    }));

    const { result: session2 } = renderHook(() => useConversations('gemini'));
    const reloadedMessages = session2.current.conversations.find((c) => c.id === conversationId)!.messages;
    const payload = buildProviderMessages(reloadedMessages, DEFAULT_AI_SETTINGS);
    const userMsg = payload.find((m) => m.role === 'user')!;

    expect(userMsg.images).toBeUndefined(); // there was never an image to begin with
    expect(userMsg.content).toContain('The quarterly report is attached for review.'); // real text, really sent
    expect(expiredAttachmentNotice(reloadedMessages[0].attachments)).toBeNull(); // nothing expired — must not claim otherwise
  });

  it('Scenario 5: a mixed message (image + text + scanned PDF) — after reload, only the real text is sent, and the notice names both expired kinds without implicating the text attachment', () => {
    const { result: session1 } = renderHook(() => useConversations('gemini'));
    let conversationId = '';
    act(() => { conversationId = session1.current.createConversation('general'); });
    act(() => session1.current.appendMessage(conversationId, {
      id: 'msg-1', role: 'user', content: 'look at these',
      createdAt: new Date().toISOString(),
      attachments: [imageAttachment(), textAttachment(), scannedPdfAttachment()],
    }));

    const { result: session2 } = renderHook(() => useConversations('gemini'));
    const reloadedMessages = session2.current.conversations.find((c) => c.id === conversationId)!.messages;
    const reloadedAttachments = reloadedMessages[0].attachments!;
    const payload = buildProviderMessages(reloadedMessages, DEFAULT_AI_SETTINGS);
    const userMsg = payload.find((m) => m.role === 'user')!;

    expect(userMsg.images).toBeUndefined(); // both the image and the scanned pages are gone
    expect(userMsg.content).toContain('The quarterly report is attached for review.'); // text alone survives
    expect(expiredAttachmentNotice(reloadedAttachments)).toMatch(/^The image\/scanned document /); // names both, not the text
    // Metadata for all three survives even though only one's bytes do — the notice and the
    // payload both have enough information to tell the user exactly what's still usable.
    expect(reloadedAttachments.map((a) => a.name).sort()).toEqual(['notes.txt', 'photo.png', 'scan.pdf']);
  });

  it('M2 contrast case: in the SAME session (no reload at all), the image is still genuinely sent — this is what the stale-state regression this session already fixed elsewhere would have broken', () => {
    const { result } = renderHook(() => useConversations('gemini'));
    let conversationId = '';
    act(() => { conversationId = result.current.createConversation('general'); });
    act(() => result.current.appendMessage(conversationId, {
      id: 'msg-1', role: 'user', content: 'what is this?',
      createdAt: new Date().toISOString(), attachments: [imageAttachment()],
    }));

    // No second hook instance here — same session, same in-memory state, exactly what a
    // same-session Retry actually reads.
    const messages = result.current.conversations.find((c) => c.id === conversationId)!.messages;
    const payload = buildProviderMessages(messages, DEFAULT_AI_SETTINGS);
    expect(payload.find((m) => m.role === 'user')!.images).toEqual(['data:image/png;base64,AAAA']);
    expect(expiredAttachmentNotice(messages[0].attachments)).toBeNull();
  });
});
