import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AboutCreditsContent } from './AboutCreditsContent';

describe('AboutCreditsContent', () => {
  it('renders medical disclaimer clarifying app does not calculate or change medication dosage', () => {
    render(<AboutCreditsContent />);

    expect(
      screen.getByRole('heading', { name: /disclaimer medis/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/tidak menghitung, menentukan, atau mengubah dosis obat/i),
    ).toBeInTheDocument();
  });

  it('renders Kelompok 1 team credits and official TB references', () => {
    const { container } = render(<AboutCreditsContent />);

    expect(
      screen.getByRole('heading', { name: /kelompok 1/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/rio cahya ramadhan/i)).toBeInTheDocument();
    expect(screen.getByText(/kemenkes ri.*toss tbc/i)).toBeInTheDocument();
    expect(screen.getByText(/world health organization.*who/i)).toBeInTheDocument();
    expect(screen.getByText(/dinas kesehatan.*garut|dinkes garut/i)).toBeInTheDocument();
    expect(
      screen.getByText(/aset terbuka.*creative commons/i),
    ).toBeInTheDocument();

    // Ensure no em-dash appears in user-facing UI copy
    expect(container.textContent).not.toContain('\u2014');
  });
});
