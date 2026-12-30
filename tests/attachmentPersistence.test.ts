import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  expiredAttachmentNotice,
  hasImageAttachment,
  attachmentsWithImages,
  attachmentsWithText,
  type Attachment,
} from '@/features/ai/logic/attachmentTypes';
import { useConversations, CONVERSATIONS_STORAGE_KEY } from '@/features/ai/logic/useConversations';
import type { ChatMessage } from '@/features/ai/logic/aiTypes';

// Phase 9 / M1 — attachment persistence. The underlying logic (stripUnpersistableAttachmentData,
// expiredAttachmentNotice) already existed before this file was added, with careful doc comments
// referencing earlier phases, but had ZERO test coverage of any kind — not even a plain unit test
// of the pure functions. PHASE_STATUS.md already said as much ("M1/M2 manual test NOT executed").
// This covers: the pure expiry-detection logic, and the real hook-level persist/reload cycle
// (a fresh useConversations() mount reading the same localStorage a previous one wrote to, which
// is what an actual page reload does). It does NOT cover the full AiAssistantPage-level Retry/
// Edit/Continue integration (mocking all 9 providers end-to-end) — that remains a real, named gap.

function imageAttachment(overrides: Partial<Attachment> = {}): Attachment {
  return {
    id: 'att-1',
    name: 'photo.png',
    size: 1024,
    type: 'image/png',
    status: 'ready',
    dataUrl: 'data:image/png;base64,AAAA',
    previewUrl: 'blob:http://localhost/fake-preview',
    ...overrides,
  };
}

function scannedPdfAttachment(overrides: Partial<Attachment> = {}): Attachment {
  return {
    id: 'att-2',
    name: 'scan.pdf',
    size: 2048,
    type: 'application/pdf',
    status: 'ready',
    pageImages: ['data:image/jpeg;base64,BBBB', 'data:image/jpeg;base64,CCCC'],
    hadRasterizedPages: true,
    ...overrides,
  };
}

function textAttachment(overrides: Partial<Attachment> = {}): Attachment {
  return {
    id: 'att-3',
    name: 'notes.txt',
    size: 256,
    type: 'text/plain',
    status: 'ready',
    text: 'some extracted text',
    ...overrides,
  };
}

describe('expiredAttachmentNotice (pure logic)', () => {
  it('returns null when there were never any images or scanned pages', () => {
    expect(expiredAttachmentNotice([textAttachment()])).toBeNull();
    expect(expiredAttachmentNotice(undefined)).toBeNull();
    expect(expiredAttachmentNotice([])).toBeNull();
  });

  it('returns null while the image data is still genuinely present', () => {
    expect(expiredAttachmentNotice([imageAttachment()])).toBeNull();
  });

  it('reports an image as expired once its bytes are gone but the metadata remains (post-reload shape)', () => {
    const { dataUrl: _dataUrl, previewUrl: _previewUrl, ...withoutBytes } = imageAttachment();
    const notice = expiredAttachmentNotice([withoutBytes as Attachment]);
    expect(notice).toMatch(/image.*no longer available/i);
  });

  it('reports a scanned document as expired using hadRasterizedPages, not pageImages, once pageImages is stripped', () => {
    const { pageImages: _pageImages, ...withoutPages } = scannedPdfAttachment();
    const notice = expiredAttachmentNotice([withoutPages as Attachment]);
    expect(notice).toMatch(/scanned document.*no longer available/i);
  });

  it('distinguishes "image" vs "scanned document" vs both in the message wording', () => {
    const { dataUrl: _d, previewUrl: _p, ...img } = imageAttachment();
    const { pageImages: _pg, ...scan } = scannedPdfAttachment();
    expect(expiredAttachmentNotice([img as Attachment])).toMatch(/^The image /);
    expect(expiredAttachmentNotice([scan as Attachment])).toMatch(/^The scanned document /);
    expect(expiredAttachmentNotice([img as Attachment, scan as Attachment])).toMatch(/^The image\/scanned document /);
  });

  it('is unaffected by an unrelated text attachment losing nothing (mixed message, only the image expired)', () => {
    const { dataUrl: _d, previewUrl: _p, ...img } = imageAttachment();
    const notice = expiredAttachmentNotice([img as Attachment, textAttachment()]);
    expect(notice).toMatch(/image.*no longer available/i);
  });
});

describe('attachment filters agree with expiredAttachmentNotice about what counts as "present"', () => {
  it('attachmentsWithImages/hasImageAttachment also see the stripped image as gone', () => {
    const { dataUrl: _d, previewUrl: _p, ...img } = imageAttachment();
    expect(hasImageAttachment([img as Attachment])).toBe(false);
    expect(attachmentsWithImages([img as Attachment])).toHaveLength(0);
  });

  it('attachmentsWithText is unaffected by image stripping (text and image expiry are independent)', () => {
    expect(attachmentsWithText([textAttachment()])).toHaveLength(1);
  });
});

describe('useConversations — real persist-then-reload cycle (M1: "attach, reload, reopen, check availability")', () => {
  it('a fresh mount reading the same storage sees the image attachment\'s metadata but not its bytes', () => {
    // First "session": attach an image to a real message in a real conversation.
    const { result: session1 } = renderHook(() => useConversations('gemini'));
    let conversationId = '';
    act(() => { conversationId = session1.current.createConversation('general'); });

    const userMessage: ChatMessage = {
      id: 'msg-1',
      role: 'user',
      content: 'what is in this photo?',
      createdAt: new Date().toISOString(),
      attachments: [imageAttachment()],
    };
    act(() => session1.current.appendMessage(conversationId, userMessage));

    // Still within the same session, the real bytes are there — this is what the composer
    // would actually send if the user hit Send right now.
    const liveAttachments = session1.current.conversations.find((c) => c.id === conversationId)!.messages[0].attachments;
    expect(hasImageAttachment(liveAttachments)).toBe(true);
    expect(expiredAttachmentNotice(liveAttachments)).toBeNull();

    // "Reload": a brand-new hook instance, mounted fresh, reading whatever is actually in
    // localStorage right now — exactly what happens on an actual page reload, as opposed to
    // reusing the same React state session1 already has in memory.
    const { result: session2 } = renderHook(() => useConversations('gemini'));
    const reloadedMessage = session2.current.conversations.find((c) => c.id === conversationId)!.messages[0];

    expect(reloadedMessage.attachments).toHaveLength(1);
    expect(reloadedMessage.attachments![0].name).toBe('photo.png'); // metadata survives
    expect(reloadedMessage.attachments![0].dataUrl).toBeUndefined(); // bytes do not
    expect(reloadedMessage.attachments![0].previewUrl).toBeUndefined();
    expect(hasImageAttachment(reloadedMessage.attachments)).toBe(false);
    expect(expiredAttachmentNotice(reloadedMessage.attachments)).toMatch(/image.*no longer available/i);
  });

  it('a scanned PDF\'s hadRasterizedPages survives reload even though pageImages itself does not', () => {
    const { result: session1 } = renderHook(() => useConversations('gemini'));
    let conversationId = '';
    act(() => { conversationId = session1.current.createConversation('general'); });
    act(() => session1.current.appendMessage(conversationId, {
      id: 'msg-2',
      role: 'user',
      content: 'summarize this scan',
      createdAt: new Date().toISOString(),
      attachments: [scannedPdfAttachment()],
    }));

    const { result: session2 } = renderHook(() => useConversations('gemini'));
    const reloaded = session2.current.conversations.find((c) => c.id === conversationId)!.messages[0].attachments![0];
    expect(reloaded.pageImages).toBeUndefined();
    expect(reloaded.hadRasterizedPages).toBe(true); // the one bit that must survive to tell "expired" apart from "never had images"
    expect(expiredAttachmentNotice([reloaded])).toMatch(/scanned document.*no longer available/i);
  });

  it('a text-only attachment (no image, nothing to expire) survives reload with its extracted text intact', () => {
    const { result: session1 } = renderHook(() => useConversations('gemini'));
    let conversationId = '';
    act(() => { conversationId = session1.current.createConversation('general'); });
    act(() => session1.current.appendMessage(conversationId, {
      id: 'msg-3',
      role: 'user',
      content: 'summarize this',
      createdAt: new Date().toISOString(),
      attachments: [textAttachment()],
    }));

    const { result: session2 } = renderHook(() => useConversations('gemini'));
    const reloaded = session2.current.conversations.find((c) => c.id === conversationId)!.messages[0].attachments![0];
    expect(reloaded.text).toBe('some extracted text'); // text is cheap to persist, unlike image bytes — never stripped
    expect(expiredAttachmentNotice([reloaded])).toBeNull();
  });

  it('M2: attachments in one conversation are never visible from another, same session, no reload', () => {
    const { result } = renderHook(() => useConversations('gemini'));
    let convA = '';
    let convB = '';
    act(() => { convA = result.current.createConversation('general'); });
    act(() => { convB = result.current.createConversation('general'); });

    act(() => result.current.appendMessage(convA, {
      id: 'a-msg', role: 'user', content: 'see this image',
      createdAt: new Date().toISOString(), attachments: [imageAttachment({ id: 'att-a', name: 'conversation-a.png' })],
    }));
    act(() => result.current.appendMessage(convB, {
      id: 'b-msg', role: 'user', content: 'no attachment here',
      createdAt: new Date().toISOString(),
    }));

    const a = result.current.conversations.find((c) => c.id === convA)!;
    const b = result.current.conversations.find((c) => c.id === convB)!;
    expect(a.messages[0].attachments).toHaveLength(1);
    expect(a.messages[0].attachments![0].name).toBe('conversation-a.png');
    expect(b.messages[0].attachments ?? []).toHaveLength(0); // never inherits A's attachment

    // Switching back and forth (reading .conversations repeatedly) doesn't mutate either list.
    expect(result.current.conversations.find((c) => c.id === convA)!.messages[0].attachments).toHaveLength(1);
    expect(result.current.conversations.find((c) => c.id === convB)!.messages[0].attachments ?? []).toHaveLength(0);
  });

  it('malformed stored attachments (missing id/name) are dropped on read rather than crashing the conversation list', () => {
    window.localStorage.setItem(
      CONVERSATIONS_STORAGE_KEY,
      JSON.stringify([
        {
          id: 'conv-broken',
          title: 'Broken',
          providerId: 'gemini',
          folder: 'general',
          pinned: false,
          archived: false,
          deletedAt: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          messages: [
            {
              id: 'msg-broken',
              role: 'user',
              content: 'hi',
              createdAt: new Date().toISOString(),
              attachments: [{ notAnId: true }, { id: 'ok', name: 'still-here.txt', status: 'ready' }],
            },
          ],
        },
      ])
    );
    const { result } = renderHook(() => useConversations('gemini'));
    expect(() => result.current.conversations).not.toThrow();
    const msg = result.current.conversations[0].messages[0];
    expect(msg.attachments).toHaveLength(1);
    expect(msg.attachments![0].name).toBe('still-here.txt');
  });
});
