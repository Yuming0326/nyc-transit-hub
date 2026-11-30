import React, { useEffect, useMemo, useRef, useState } from 'react';
import { routeColor } from '../services/routeColors';

const WIDTH = 800;
const HEIGHT = 500;
const PAD = 24;
const MAX_ZOOM = 40;
const FULL_VIEW = { x: 0, y: 0, w: WIDTH, h: HEIGHT };

function featureLines(feature) {
  const raw = feature?.geometry?.coordinates || [];
  return feature?.geometry?.type === 'MultiLineString' ? raw : [raw];
}

const validPoint = point => Array.isArray(point) && point.length >= 2 && Number.isFinite(point[0]) && Number.isFinite(point[1]);

function clampView(view) {
  const w = Math.min(WIDTH, Math.max(WIDTH / MAX_ZOOM, view.w));
  const h = w * HEIGHT / WIDTH;
  return { w, h, x: Math.min(WIDTH - w, Math.max(0, view.x)), y: Math.min(HEIGHT - h, Math.max(0, view.y)) };
}

// Fit a box (in map units) into the 800x500 frame, keeping the frame's aspect ratio.
function fitView(box, padding = 30) {
  if (!box) return FULL_VIEW;
  let w = box.maxX - box.minX + padding * 2;
  let h = box.maxY - box.minY + padding * 2;
  if (w / h > WIDTH / HEIGHT) h = w * HEIGHT / WIDTH; else w = h * WIDTH / HEIGHT;
  if (w >= WIDTH) return FULL_VIEW;
  const cx = (box.minX + box.maxX) / 2, cy = (box.minY + box.maxY) / 2;
  return clampView({ x: cx - w / 2, y: cy - h / 2, w, h });
}

function zoomAround(current, nextWidth, fx = 0.5, fy = 0.5) {
  const w = Math.min(WIDTH, Math.max(WIDTH / MAX_ZOOM, nextWidth));
  const h = w * HEIGHT / WIDTH;
  return clampView({ x: current.x + (current.w - w) * fx, y: current.y + (current.h - h) * fy, w, h });
}

function growBox(box, [x, y]) {
  if (!box) return { minX: x, maxX: x, minY: y, maxY: y };
  if (x < box.minX) box.minX = x;
  if (x > box.maxX) box.maxX = x;
  if (y < box.minY) box.minY = y;
  if (y > box.maxY) box.maxY = y;
  return box;
}

export default function TransitMap({ data, mode = 'subway', routeId = '', selectedId, onSelect, vehicles = [], labels = {} }) {
  const model = useMemo(() => {
    const features = data?.geometry?.features || [];
    const entities = [...(data?.stations || []), ...(data?.stops || [])].filter(item => Number.isFinite(item?.longitude) && Number.isFinite(item?.latitude));
    // A loop, not Math.min(...array): the full subway geometry has too many points to spread as arguments.
    const bounds = { minLng: Infinity, maxLng: -Infinity, minLat: Infinity, maxLat: -Infinity };
    const extend = ([lng, lat]) => {
      if (lng < bounds.minLng) bounds.minLng = lng;
      if (lng > bounds.maxLng) bounds.maxLng = lng;
      if (lat < bounds.minLat) bounds.minLat = lat;
      if (lat > bounds.maxLat) bounds.maxLat = lat;
    };
    for (const feature of features) for (const line of featureLines(feature)) for (const point of line) if (validPoint(point)) extend(point);
    for (const item of entities) extend([item.longitude, item.latitude]);
    if (!Number.isFinite(bounds.minLng)) return null;
    // Equal scale on both axes, with longitude shrunk by cos(latitude) so the city keeps its shape.
    const midLat = (bounds.minLat + bounds.maxLat) / 2;
    const lngScale = Math.cos(midLat * Math.PI / 180);
    const spanX = Math.max((bounds.maxLng - bounds.minLng) * lngScale, 1e-6);
    const spanY = Math.max(bounds.maxLat - bounds.minLat, 1e-6);
    const scale = Math.min((WIDTH - PAD * 2) / spanX, (HEIGHT - PAD * 2) / spanY);
    const offsetX = (WIDTH - spanX * scale) / 2, offsetY = (HEIGHT - spanY * scale) / 2;
    const project = ([lng, lat]) => [offsetX + (lng - bounds.minLng) * lngScale * scale, offsetY + (bounds.maxLat - lat) * scale];
    const lines = features.flatMap(feature => {
      const route = feature?.properties?.route_id || '';
      return featureLines(feature).map((line, index) => {
        const points = line.filter(validPoint).map(project);
        return { id: `${feature?.properties?.id || route || 'route'}-${index}`, route, points, path: points.map(point => `${point[0].toFixed(1)},${point[1].toFixed(1)}`).join(' ') };
      });
    });
    const points = entities.map(item => ({ ...item, xy: project([item.longitude, item.latitude]) }));
    return { lines, points, project };
  }, [data]);

  const svgRef = useRef(null);
  const drag = useRef(null);
  const suppressClick = useRef(false);
  const [view, setView] = useState(FULL_VIEW);
  const zoom = WIDTH / view.w;

  const focus = useMemo(() => {
    if (!model) return null;
    let box = null;
    const lines = mode === 'subway' && routeId ? model.lines.filter(line => line.route === routeId) : model.lines;
    for (const line of lines) for (const point of line.points) box = growBox(box, point);
    if (mode === 'bus') for (const item of model.points) box = growBox(box, item.xy);
    return box;
  }, [model, mode, routeId]);

  // Zoom to the chosen route (or the whole map) whenever the data or route changes.
  useEffect(() => { setView(fitView(focus)); }, [focus]);

  // React's onWheel is passive, so attach a real listener to stop the page from scrolling while zooming.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return undefined;
    function onWheel(event) {
      event.preventDefault();
      const rect = svg.getBoundingClientRect();
      const fx = (event.clientX - rect.left) / rect.width, fy = (event.clientY - rect.top) / rect.height;
      const factor = Math.exp(event.deltaY * 0.0015);
      setView(current => zoomAround(current, current.w * factor, fx, fy));
    }
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [model]);

  function onPointerDown(event) {
    if (event.button !== 0) return;
    suppressClick.current = false;
    drag.current = { x: event.clientX, y: event.clientY, view, moved: false };
  }
  function onPointerMove(event) {
    const start = drag.current;
    if (!start) return;
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    if (!start.moved && Math.hypot(dx, dy) < 4) return;
    if (!start.moved) { start.moved = true; svgRef.current?.setPointerCapture?.(event.pointerId); }
    const rect = svgRef.current.getBoundingClientRect();
    setView(clampView({ ...start.view, x: start.view.x - dx * start.view.w / rect.width, y: start.view.y - dy * start.view.h / rect.height }));
  }
  function onPointerUp(event) {
    // A drag ends with a click on whatever is under the pointer; ignore that one click.
    suppressClick.current = Boolean(drag.current?.moved);
    if (drag.current?.moved) svgRef.current?.releasePointerCapture?.(event.pointerId);
    drag.current = null;
  }
  function select(entity) {
    if (suppressClick.current) { suppressClick.current = false; return; }
    onSelect?.(entity);
  }

  if (!model) return <p>No mapped geometry or coordinates are available.</p>;
  const highlighting = mode === 'subway' && Boolean(routeId);
  const unit = 1 / zoom;
  const shownPoints = highlighting ? model.points.filter(item => item.routes?.includes(routeId)) : model.points;
  const showAllLabels = zoom >= 3 && shownPoints.length <= 120;
  const ordered = highlighting ? [...model.lines.filter(line => line.route !== routeId), ...model.lines.filter(line => line.route === routeId)] : model.lines;
  const vehiclePoints = vehicles.filter(item => Number.isFinite(item?.longitude) && Number.isFinite(item?.latitude)).map(item => ({ ...item, xy: model.project([item.longitude, item.latitude]) }));

  return <div className="map-frame map-interactive">
    <svg ref={svgRef} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} role="img" aria-label="Transit route map. Scroll or use the buttons to zoom, drag to move." onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
      <rect width={WIDTH} height={HEIGHT} className="map-background" />
      {ordered.map(line => {
        const active = !highlighting || line.route === routeId;
        return <polyline key={line.id} points={line.path} className={`map-line${active ? '' : ' map-line-faded'}${highlighting && active ? ' map-line-active' : ''}`} style={{ stroke: routeColor(line.route, mode) }} vectorEffect="non-scaling-stroke" />;
      })}
      {shownPoints.map(entity => {
        const [x, y] = entity.xy;
        const isSelected = selectedId === entity.id;
        const radius = (isSelected ? 8 : highlighting || mode === 'bus' ? 4.5 : 2.6) * unit;
        return <g key={entity.id} className="map-point" role="button" tabIndex="0" aria-label={entity.name} aria-pressed={isSelected} onClick={() => select(entity)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect?.(entity); } }}>
          <title>{entity.name}</title>
          <circle cx={x} cy={y} r={radius} style={{ strokeWidth: (isSelected ? 3 : 1.6) * unit }} className={isSelected ? 'map-selected' : ''} />
          {(isSelected || showAllLabels) && <text x={x + 11 * unit} y={y + 4 * unit} style={{ fontSize: (isSelected ? 13 : 11) * unit, strokeWidth: 4 * unit }}>{entity.name}</text>}
        </g>;
      })}
      {vehiclePoints.map(vehicle => {
        const [x, y] = vehicle.xy;
        const size = 11 * unit;
        return <g key={`vehicle-${vehicle.id}`} className="map-vehicle">
          <title>{`${labels.bus || 'Bus'} ${vehicle.id}`}</title>
          <rect x={x - size / 2} y={y - size / 2} width={size} height={size} rx={3 * unit} style={{ strokeWidth: 2 * unit }} />
        </g>;
      })}
    </svg>
    <div className="map-controls">
      <button type="button" aria-label={labels.zoomIn || 'Zoom in'} onClick={() => setView(current => zoomAround(current, current.w / 1.6))} disabled={zoom >= MAX_ZOOM - 0.01}>+</button>
      <button type="button" aria-label={labels.zoomOut || 'Zoom out'} onClick={() => setView(current => zoomAround(current, current.w * 1.6))} disabled={zoom <= 1.001}>−</button>
      <button type="button" aria-label={labels.resetView || 'Reset view'} title={labels.resetView || 'Reset view'} onClick={() => setView(fitView(focus))}>⤢</button>
    </div>
  </div>;
}
