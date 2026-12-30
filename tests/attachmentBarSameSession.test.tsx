import { useState } from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToastProvider } from '@/components/ToastProvider';
import { AttachmentBar } from '@/features/ai/components/AttachmentBar';
import type { Attachment } from '@/features/ai/logic/attachmentTypes';

// M2 — same-session attachment reliability. The failure mode M2 protects against is the
// opposite of M1's: falsely losing/corrupting an attachment's data while it is genuinely still
// available in memory, through stale closures, race conditions between concurrent FileReader
// completions, or a removal accidentally affecting the wrong attachment. AttachmentBar.tsx is
// the real, actual code this all runs through — tested directly here (real file input, real
// FileReader, real userEvent interactions) rather than re-implemented.

function Harness({ onAttachmentsChange }: { onAttachmentsChange?: (a: Attachment[]) => void } = {}) {
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  return (
    <ToastProvider>
      <AttachmentBar
        attachments={attachments}
        onChange={(update) => {
          setAttachments((current) => {
            const next = typeof update === 'function' ? update(current) : update;
            onAttachmentsChange?.(next);
            return next;
          });
        }}
      />
    </ToastProvider>
  );
}

function pngFile(name: string, byte: number): File {
  return new File([new Uint8Array([byte, byte, byte])], name, { type: 'image/png' });
}

describe('AttachmentBar — same-session reliability (M2)', () => {
  it('an uploaded image progresses from reading to ready with its own real dataUrl', async () => {
    const { container } = render(<Harness />);
    const input = container.querySelector('input[type=file]') as HTMLInputElement;

    await userEvent.upload(input, pngFile('a.png', 1));
    expect(screen.getByText('a.png')).toBeInTheDocument();
    // Settles to 'ready' once the real FileReader resolves — not asserted as instantaneous.
    await waitFor(() => expect(screen.queryByLabelText('Reading file')).not.toBeInTheDocument());
    expect(screen.getByAltText('a.png')).toHaveAttribute('src', expect.stringContaining('blob:'));
  });

  it('two images uploaded together each resolve to their own correct state, never swapped', async () => {
    let latest: Attachment[] = [];
    const { container } = render(<Harness onAttachmentsChange={(a) => { latest = a; }} />);
    const input = container.querySelector('input[type=file]') as HTMLInputElement;

    await userEvent.upload(input, [pngFile('first.png', 1), pngFile('second.png', 2)]);
    await waitFor(() => {
      expect(latest.every((a) => a.status === 'ready')).toBe(true);
    });
    expect(latest).toHaveLength(2);
    const first = latest.find((a) => a.name === 'first.png')!;
    const second = latest.find((a) => a.name === 'second.png')!;
    expect(first.dataUrl).toBeDefined();
    expect(second.dataUrl).toBeDefined();
    expect(first.dataUrl).not.toBe(second.dataUrl); // distinct files really did produce distinct bytes
  });

  it('removing one attachment leaves every other attachment\'s data completely untouched', async () => {
    let latest: Attachment[] = [];
    const { container } = render(<Harness onAttachmentsChange={(a) => { latest = a; }} />);
    const input = container.querySelector('input[type=file]') as HTMLInputElement;

    await userEvent.upload(input, [pngFile('keep.png', 7), pngFile('drop.png', 9)]);
    await waitFor(() => expect(latest.every((a) => a.status === 'ready')).toBe(true));
    const keepDataUrlBefore = latest.find((a) => a.name === 'keep.png')!.dataUrl;

    await userEvent.click(screen.getByRole('button', { name: 'Remove drop.png' }));

    expect(screen.queryByText('drop.png')).not.toBeInTheDocument();
    expect(screen.getByText('keep.png')).toBeInTheDocument();
    expect(latest).toHaveLength(1);
    expect(latest[0].name).toBe('keep.png');
    expect(latest[0].dataUrl).toBe(keepDataUrlBefore); // untouched by the sibling's removal
  });

  it('removing an attachment before its FileReader resolves does not let it reappear once the read finishes', async () => {
    let latest: Attachment[] = [];
    const { container } = render(<Harness onAttachmentsChange={(a) => { latest = a; }} />);
    const input = container.querySelector('input[type=file]') as HTMLInputElement;

    await userEvent.upload(input, pngFile('fleeting.png', 3));
    // Deliberately not awaiting the read to finish — remove it mid-flight, while it may still
    // be in the 'reading' state (functional update below is what protects against a stale
    // resolution resurrecting it either way, regardless of exact timing here).
    const removeBtn = await screen.findByRole('button', { name: 'Remove fleeting.png' });
    await userEvent.click(removeBtn);
    expect(latest).toHaveLength(0);

    // Give any in-flight FileReader callback a chance to fire and attempt its functional
    // update — it must find nothing to update rather than reintroducing the attachment.
    await new Promise((r) => setTimeout(r, 50));
    expect(latest).toHaveLength(0);
    expect(screen.queryByText('fleeting.png')).not.toBeInTheDocument();
  });

  it('uploading a new attachment after a removal does not inherit the removed attachment\'s id or stale state', async () => {
    let latest: Attachment[] = [];
    const { container } = render(<Harness onAttachmentsChange={(a) => { latest = a; }} />);
    const input = container.querySelector('input[type=file]') as HTMLInputElement;

    await userEvent.upload(input, pngFile('old.png', 5));
    await waitFor(() => expect(latest[0]?.status).toBe('ready'));
    const oldId = latest[0].id;
    await userEvent.click(screen.getByRole('button', { name: 'Remove old.png' }));
    expect(latest).toHaveLength(0);

    await userEvent.upload(input, pngFile('new.png', 6));
    await waitFor(() => expect(latest[0]?.status).toBe('ready'));
    expect(latest).toHaveLength(1);
    expect(latest[0].id).not.toBe(oldId); // crypto.randomUUID() per file — never reused
    expect(latest[0].name).toBe('new.png');
    expect(latest[0].dataUrl).toBeDefined();
  });
});
