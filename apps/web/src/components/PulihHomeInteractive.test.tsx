import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PublicHeader } from './PublicHeader';
import {
  PulihFaqAccordion,
  PulihHeroSimulator,
  PulihMotionShell,
  PulihMotionToggle,
  PulihRoleExplorer,
} from './PulihHomeInteractive';

describe('Pulih interactive home & header controls (R-26, R-32, R-35)', () => {
  it('opens and closes mobile navigation drawer by click and Escape key', () => {
    render(<PublicHeader activePath="/" />);

    const toggle = screen.getByRole('button', { name: /buka menu navigasi/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByRole('navigation', { name: /navigasi seluler/i }),
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('switches hero simulator roles and updates synchronized dose state on click', () => {
    const { container } = render(<PulihHeroSimulator />);

    expect(screen.getByText(/menunggu konfirmasi/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /tandai sudah minum/i }));
    expect(screen.getByText(/sudah diminum 07:04/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /^dokter$/i }));
    expect(screen.getByText(/pasien io-kdxxqb tercatat patuh hari ini/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /uji \+30 mnt ke pmo/i }));
    expect(screen.getByText(/perlu perhatian \(\+30 mnt\)/i)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /^pmo$/i })).toHaveAttribute('aria-selected', 'true');

    fireEvent.click(screen.getByRole('button', { name: /reset status/i }));
    expect(screen.getByText(/menunggu konfirmasi/i)).toBeInTheDocument();

    // Hard Gate R-02: zero em dashes
    expect(container.textContent).not.toContain('\u2014');
  });

  it('switches role explorer tabs with matching real CTA links', () => {
    const { container } = render(<PulihRoleExplorer />);

    expect(
      screen.getByRole('link', { name: /masuk ke dashboard dokter/i }),
    ).toHaveAttribute('href', '/login');

    fireEvent.click(screen.getByRole('tab', { name: /pasien tbc/i }));
    expect(
      screen.getByRole('link', { name: /daftar sebagai pasien/i }),
    ).toHaveAttribute('href', '/register');

    fireEvent.click(screen.getByRole('tab', { name: /keluarga \/ pmo/i }));
    expect(
      screen.getByRole('link', { name: /daftar sebagai pmo/i }),
    ).toHaveAttribute('href', '/register');

    expect(container.textContent).not.toContain('\u2014');
  });

  it('toggles FAQ accordion answers cleanly on click', () => {
    const { container } = render(<PulihFaqAccordion />);

    const firstTrigger = screen.getByRole('button', {
      name: /apakah pulih menghitung atau mengubah dosis obat tbc saya/i,
    });
    expect(firstTrigger).toHaveAttribute('aria-expanded', 'true');

    const iosTrigger = screen.getByRole('button', {
      name: /saya menggunakan iphone \(ios\)/i,
    });
    expect(iosTrigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(iosTrigger);
    expect(iosTrigger).toHaveAttribute('aria-expanded', 'true');
    expect(firstTrigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText(/safari atau chrome/i)).toBeInTheDocument();

    expect(container.textContent).not.toContain('\u2014');
  });

  it('pauses and resumes continuous ambient background motion on toggle click (R-39)', () => {
    const { container } = render(
      <PulihMotionShell>
        <PulihMotionToggle />
      </PulihMotionShell>,
    );

    const shell = container.querySelector('[data-motion]');
    expect(shell).toHaveAttribute('data-motion', 'playing');

    const toggle = screen.getByRole('button', { name: /jeda animasi latar/i });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(toggle);
    expect(shell).toHaveAttribute('data-motion', 'paused');
    expect(
      screen.getByRole('button', { name: /putar animasi latar/i }),
    ).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(
      screen.getByRole('button', { name: /putar animasi latar/i }),
    );
    expect(shell).toHaveAttribute('data-motion', 'playing');
  });
});
