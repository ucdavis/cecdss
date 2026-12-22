import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import 'jest-canvas-mock';
import { Browser } from 'leaflet';
import { MapContainer } from 'react-leaflet';
import { MemoryRouter } from 'react-router-dom';
import { SaveModelProvider } from '../../../Context/saveModel';
import { fakeallYearResults, fakeYearlyResult } from '../Utils/mockData';
import { ClusterTransportationRoutesLayer } from './ClusterTransportationRoutesLayer';
import { MapContainerComponent } from './MapContainer';

jest.mock('react-ga4', () => ({ event: jest.fn() }));
jest.mock('../Results/ResultsCharts', () => ({ ResultsCharts: () => null }));
jest.mock('./PrintControl', () => ({ PrintControl: () => null }));
jest.mock('react-esri-leaflet', () => ({
  FeatureLayer: ({ url, where }: { url: string; where?: string }) => (
    <span data-testid='overlay' data-url={url} data-where={where} />
  )
}));

// jsdom implements SVG paths, but lacks the createSVGRect test Leaflet uses.
const originalSvg = Browser.svg;
beforeAll(() => {
  Object.assign(Browser, { svg: true });
});
afterAll(() => {
  Object.assign(Browser, { svg: originalSvg });
});

function renderMap() {
  return render(
    <MemoryRouter>
      <SaveModelProvider>
        <MapContainerComponent />
      </SaveModelProvider>
    </MemoryRouter>
  );
}

it('shows one USGS basemap at a time and keeps the selected overlays', async () => {
  const { container } = renderMap();
  const tileUrls = () =>
    Array.from(
      container.querySelectorAll<HTMLImageElement>('img.leaflet-tile')
    ).map(tile => tile.src);
  await waitFor(() => expect(tileUrls().length).toBeGreaterThan(0));
  const initial = tileUrls();
  expect(initial[0]).toMatch(/USGSTopo\/MapServer\/tile\/9\/197\/84$/);
  expect(
    container.querySelectorAll('.leaflet-tile-pane .leaflet-layer')
  ).toHaveLength(1);

  fireEvent.click(screen.getByLabelText('Fire Hazard Zones'));
  fireEvent.click(screen.getByLabelText('Public Land Ownership'));
  fireEvent.click(screen.getByLabelText('Census Urban Areas'));
  const overlays = () => screen.getAllByTestId('overlay');
  expect(overlays()).toHaveLength(4);
  const boundaries = container.querySelector('.leaflet-boundaries-pane');
  expect(boundaries).toHaveStyle({ zIndex: '350' });
  overlays().forEach(layer => expect(boundaries).toContainElement(layer));
  expect(overlays().map(layer => layer.dataset.url)).toEqual(
    expect.arrayContaining([
      expect.stringContaining('FHSZSRA_23_3/FeatureServer/0'),
      expect.stringContaining('FHSALRA25_v1_All/FeatureServer/0'),
      expect.stringContaining('Public_Land_Ownership_view/FeatureServer/0'),
      expect.stringContaining('USA_Census_Urban_Areas/FeatureServer/0')
    ])
  );
  expect(
    overlays().filter(layer => layer.dataset.where === 'FHSZ IN (1, 2, 3)')
  ).toHaveLength(2);
  fireEvent.click(screen.getByLabelText('USGS Aerial Imagery'));
  expect(tileUrls()).toEqual(
    initial.map(url => url.replace('USGSTopo', 'USGSImageryOnly'))
  );
  expect(overlays()).toHaveLength(4);
  fireEvent.click(screen.getByLabelText('Fire Hazard Zones'));
  expect(overlays()).toHaveLength(2);
  fireEvent.click(screen.getByLabelText('USGS Topo'));
  expect(tileUrls()).toEqual(initial);
});

it('runs the model at the default location and shows aggregate and yearly results', async () => {
  const originalFetch = window.fetch;
  const requests: { year: number }[] = [];
  window.fetch = jest.fn(async (url, options) => {
    const input = JSON.parse(String(options?.body));
    let data: unknown;
    if (String(url).endsWith('/shorten-url')) {
      data = { shortUrl: 'test-model' };
    } else if (String(url).endsWith('/initialProcessing')) {
      data = JSON.parse(JSON.stringify(fakeallYearResults));
    } else if (String(url).endsWith('/process')) {
      requests.push(input);
      data = { ...fakeYearlyResult, year: input.year };
    } else {
      throw new Error('Unexpected request ' + url);
    }
    return { ok: true, json: async () => data } as Response;
  });
  try {
    renderMap();
    fireEvent.change(screen.getAllByRole('combobox')[0], {
      target: { value: '4' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Run Model' }));
    await screen.findByText('All Results');
    expect(requests[0]).toMatchObject({
      facilityLat: 37.87439641742907,
      facilityLng: -120.47592259245009,
      treatmentid: 4
    });
    expect(requests.map(request => request.year)).toEqual(
      Array.from({ length: 20 }, (_, i) => 2025 + i)
    );
    expect(screen.getByText('Crown Thin Light (TFA-20)')).toBeInTheDocument();
    expect(
      screen.getByText('Capital Cost ($)').parentElement
    ).toHaveTextContent('$96,256,611');
    expect(
      screen.getByText('Net Electrical Capacity (kWe)').parentElement
    ).toHaveTextContent('25,000');
    expect(screen.getByRole('button', { name: '2044' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: '2025' }));
    expect(screen.getByText('Results For 2025')).toBeInTheDocument();
    expect(screen.getByText('$25.94')).toBeInTheDocument();
    expect(screen.getByText('$29.56')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Show Transportation' })
    ).toBeEnabled();
  } finally {
    window.fetch = originalFetch;
  }
});

it('draws all move-in batches once for a selected year and cancels on removal', async () => {
  const originalFetch = window.fetch;
  const sizes: number[] = [];
  const signals: AbortSignal[] = [];
  window.fetch = jest.fn(async (url, options) => {
    if (!String(url).endsWith('/processMoveIn'))
      throw new Error('Unexpected route request');
    sizes.push(JSON.parse(String(options?.body)).clusters.length);
    signals.push(options?.signal as AbortSignal);
    return {
      ok: true,
      json: async () => fakeYearlyResult.tripGeometries
    } as Response;
  });
  const clusters = Array(2001).fill(fakeYearlyResult.clusters[0]);
  const layer = () => (
    <MapContainer center={[39.22, -121.08]} zoom={9}>
      <ClusterTransportationRoutesLayer
        kind='moveIn'
        result={{ ...fakeYearlyResult, clusters }}
        facilityCoordinates={{ lat: 39.22, lng: -121.08 }}
      />
    </MapContainer>
  );
  try {
    const { container, rerender, unmount } = render(layer());
    await waitFor(() =>
      expect(container.querySelectorAll('path[stroke="purple"]')).toHaveLength(
        2
      )
    );
    rerender(layer());
    expect(sizes).toEqual([2000, 1]);
    expect(signals[0].aborted).toBe(false);
    unmount();
    expect(signals.every(signal => signal.aborted)).toBe(true);
  } finally {
    window.fetch = originalFetch;
  }
});
