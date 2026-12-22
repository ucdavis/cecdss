import { GeometryCollection, LineString } from 'geojson';
import { useEffect, useState } from 'react';
import { GeoJSON } from 'react-leaflet';
import { MapCoordinates, YearlyResult } from '../../models/Types';
import { serviceUrl } from '../Utils/config';

interface Props {
  facilityCoordinates: MapCoordinates;
  result: YearlyResult;
  kind: 'moveIn' | 'transportation';
}

// Match calculateMoveInDistance in cecdss-backend/transportation.ts. The
// simulation returns clusters sorted by distance for these batches.
const MOVE_IN_BATCH_SIZE = 2000;

export const ClusterTransportationRoutesLayer = ({
  facilityCoordinates: { lat, lng },
  result: { clusters },
  kind
}: Props) => {
  const [routes, setRoutes] = useState<GeometryCollection>();
  const [failed, setFailed] = useState(false);
  const moveIn = kind === 'moveIn';

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const fetchRoutes = async () => {
      const endpoint = moveIn ? 'processMoveIn' : 'processRoutes';
      const batchSize = moveIn ? MOVE_IN_BATCH_SIZE : clusters.length;
      const geometries: LineString[] = [];

      for (let i = 0; i < clusters.length; i += batchSize) {
        const response = await fetch(serviceUrl + endpoint, {
          method: 'POST',
          signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            facilityLat: lat,
            facilityLng: lng,
            clusters: clusters.slice(i, i + batchSize)
          })
        });
        if (!response.ok)
          throw new Error(`Route request failed (${response.status})`);
        geometries.push(...(await response.json()));
      }
      if (!signal.aborted)
        setRoutes({ type: 'GeometryCollection', geometries });
    };

    fetchRoutes().catch(() => {
      if (!signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [clusters, lat, lng, moveIn]);

  if (routes) {
    return (
      <GeoJSON style={{ color: moveIn ? 'purple' : 'orange' }} data={routes} />
    );
  }

  const label = moveIn ? 'Move-in' : 'Transportation';
  return (
    <div
      role='status'
      className='route-status'
      style={{ top: moveIn ? 12 : 55 }}
    >
      {failed
        ? `${label} routes unavailable. Toggle to retry.`
        : `Loading ${label.toLowerCase()} routes…`}
    </div>
  );
};
