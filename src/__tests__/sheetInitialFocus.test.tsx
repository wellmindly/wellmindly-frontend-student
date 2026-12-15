import { describe, it, expect } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Sheet } from '../components/ui/Sheet';

// The focus trap moves focus into a sheet one animation frame after it opens.
// If the student (or a screen reader) is already in a field inside it by then,
// the keystrokes must stay there: in WebKit a note typed in that frame used to
// land on the Close button and the Post button stayed disabled.
const nextFrame = () => act(() => new Promise<void>((r) => requestAnimationFrame(() => r())));

describe('Sheet initial focus', () => {
  it('moves focus into the sheet when nothing inside has focus', async () => {
    render(<Sheet open onClose={() => {}} title="Write a note"><textarea aria-label="Your note" /></Sheet>);
    await nextFrame();
    // jsdom has no layout, so the trap falls back to the panel itself.
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
  });

  it('keeps focus on a field inside the sheet that got focus first', async () => {
    render(<Sheet open onClose={() => {}} title="Write a note"><textarea aria-label="Your note" /></Sheet>);
    const field = screen.getByRole('textbox', { name: 'Your note' });
    field.focus();
    await nextFrame();
    expect(field).toHaveFocus();
  });
});
