import '@testing-library/jest-dom/vitest';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Avatar } from '../components/ui';

describe('Avatar fallback', () => {
  it('hides a broken photo and leaves the initials visible in an isolated stacking context', () => {
    const { container } = render(<Avatar src="/api/v1/counselors/assets/avatars/missing.jpg" name="Runita Rao" />);
    const img = screen.getByAltText('Runita Rao');
    fireEvent.error(img);
    expect(img).toHaveStyle({ display: 'none' });
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper).toHaveClass('isolate');
    expect(wrapper).toHaveTextContent('RR');
  });

  it('shows initials alone without a photo', () => {
    render(<Avatar name="Sam Lee" />);
    expect(screen.getByText('SL')).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
  });
});
