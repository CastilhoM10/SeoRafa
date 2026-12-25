import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LazyRazor } from './LazyRazor';

vi.mock('./RazorStage', () => ({
  default: () => <div data-testid="razor-stage" />,
}));

const ref = { current: 0.5 };

function setMotion(reduced: boolean) {
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: reduced && query.includes('reduce'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('LazyRazor', { timeout: 10_000 }, () => {
  it('keeps the fallback and never loads the 3D without WebGL', async () => {
    setMotion(false); // jsdom has no WebGL context
    const { findByTestId } = render(
      <LazyRazor variant="services" openRef={ref} fallback={<svg data-testid="art" />} />,
    );
    expect(await findByTestId('art')).toBeInTheDocument();
    // as long as the positive case below is given to show up
    await expect(findByTestId('razor-stage', {}, { timeout: 3000 })).rejects.toThrow();
  });

  it('never loads the 3D with reduced motion, even with WebGL', async () => {
    setMotion(true);
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue({} as unknown as RenderingContext);
    const { findByTestId } = render(<LazyRazor variant="hero" openRef={ref} />);
    await expect(findByTestId('razor-stage', {}, { timeout: 3000 })).rejects.toThrow();
    getContext.mockRestore();
  });

  it('loads the 3D when WebGL is there and motion is allowed', async () => {
    setMotion(false);
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue({} as unknown as RenderingContext);
    const { findByTestId } = render(<LazyRazor variant="hero" openRef={ref} />);
    expect(await findByTestId('razor-stage', {}, { timeout: 3000 })).toBeInTheDocument();
    getContext.mockRestore();
  });
});
