import * as Cesium from 'cesium';
import { useEffect, useRef } from 'react';
import type { LayerManager } from '../core/LayerManager';
import type { PickedFeatureInfo } from '../core/types';
import {
  createCesiumViewer,
  pickCoordinatesAt,
  pickFeatureInfo,
} from '../core/viewerFactory';

export interface MapClickLocation {
  longitude: number;
  latitude: number;
  screenX: number;
  screenY: number;
}

interface MapCanvasProps {
  layerManager: LayerManager;
  onViewerReady: (viewer: Cesium.Viewer) => void;
  onFeaturePick: (info: PickedFeatureInfo | null) => void;
  onMapClickLocation: (loc: MapClickLocation | null) => void;
}

export function MapCanvas({
  layerManager,
  onViewerReady,
  onFeaturePick,
  onMapClickLocation,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onViewerReadyRef = useRef(onViewerReady);
  const onFeaturePickRef = useRef(onFeaturePick);
  const onMapClickLocationRef = useRef(onMapClickLocation);

  onViewerReadyRef.current = onViewerReady;
  onFeaturePickRef.current = onFeaturePick;
  onMapClickLocationRef.current = onMapClickLocation;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const viewer = createCesiumViewer(container);
    onViewerReadyRef.current(viewer);

    void layerManager.attachViewer(viewer);

    const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
    handler.setInputAction(
      (movement: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {
        const info = pickFeatureInfo(viewer, movement.position);
        onFeaturePickRef.current(info);

        const coords = pickCoordinatesAt(viewer, movement.position);
        if (coords) {
          onMapClickLocationRef.current({
            longitude: coords.longitude,
            latitude: coords.latitude,
            screenX: movement.position.x,
            screenY: movement.position.y,
          });
        } else {
          onMapClickLocationRef.current(null);
        }
      },
      Cesium.ScreenSpaceEventType.LEFT_CLICK
    );

    return () => {
      handler.destroy();
      layerManager.destroyAll();
      if (!viewer.isDestroyed()) {
        viewer.destroy();
      }
    };
  }, [layerManager]);

  return <div ref={containerRef} className="cesium-canvas-root" />;
}
