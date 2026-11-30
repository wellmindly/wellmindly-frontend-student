import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { formatRating } from '../lib/format';
import { CoachingSection } from '../components/landing/sections/CoachingSection';
import { CoachBookingModal } from '../components/landing/sections/CoachBookingModal';
import { CounselorPickerCard } from '../components/booking/CounselorPickerCard';
import { CounselorBioModal } from '../components/booking/CounselorBioModal';
import type { Counselor } from '../components/booking/types';
import type { CoachItem } from '../components/landing/sections/types';

vi.mock('../services/api', () => ({
  default: { post: vi.fn(), get: vi.fn() },
  apiErrorMessage: vi.fn((_e: unknown, fallback: string) => fallback),
}));
vi.mock('../lib/analytics', () => ({ trackEvent: vi.fn() }));

const coach = (over: Partial<CoachItem> = {}): CoachItem => ({
  id: 'c1', name: 'Asha Rao', role: 'Counselor', init: 'AR', specs: [], rating: null, totalReviews: 0, ...over,
});
const counselor = (over: Partial<Counselor> = {}): Counselor => ({
  id: 'c1', userId: 'u1', name: 'Asha Rao', credentials: 'MA', specializations: [], bio: 'Bio',
  avatarUrl: '', averageRating: null, totalReviews: 0, ...over,
});

describe('formatRating', () => {
  it('returns null for missing or non-positive ratings', () => {
    expect(formatRating(null)).toBeNull();
    expect(formatRating(undefined)).toBeNull();
    expect(formatRating(0)).toBeNull();
    expect(formatRating(NaN)).toBeNull();
  });
  it('formats a real rating to one decimal', () => {
    expect(formatRating(4.25)).toBe('4.3');
    expect(formatRating(5)).toBe('5.0');
  });
});

describe('unrated counselors', () => {
  it('landing coach card shows New and no invented number', () => {
    render(<CoachingSection coaches={[coach()]} onSelectCoach={() => {}} />);
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(screen.queryByText('4.9')).not.toBeInTheDocument();
  });
  it('landing coach card shows the real rating when present', () => {
    render(<CoachingSection coaches={[coach({ rating: 4.6, totalReviews: 12 })]} onSelectCoach={() => {}} />);
    expect(screen.getByText('4.6')).toBeInTheDocument();
    expect(screen.queryByText('New')).not.toBeInTheDocument();
  });
  it('coach booking modal shows New and no invented number', () => {
    render(
      <CoachBookingModal selectedCoach={coach()} selectedSlot={null} bookingSlots={[]}
        onSelectSlot={() => {}} onClose={() => {}} onConfirm={() => {}} />,
    );
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(screen.queryByText(/4\.9/)).not.toBeInTheDocument();
  });
  it('picker card shows New, not 5.0', () => {
    render(<CounselorPickerCard counselor={counselor()} selected={false} onOpenDetails={() => {}} />);
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(screen.queryByText('5.0')).not.toBeInTheDocument();
  });
  it('picker card shows the real rating', () => {
    render(<CounselorPickerCard counselor={counselor({ averageRating: 4.8, totalReviews: 3 })} selected={false} onOpenDetails={() => {}} />);
    expect(screen.getByText('4.8')).toBeInTheDocument();
  });
  it('bio modal prints no rating when null, even with reviews', () => {
    render(
      <CounselorBioModal counselor={counselor({ totalReviews: 2 })} selected={false}
        onClose={() => {}} onSelect={() => {}} />,
    );
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(screen.queryByText('null')).not.toBeInTheDocument();
  });
});
