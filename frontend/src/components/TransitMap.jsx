import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { lineOf, routeColor } from '../services/routeColors';

// OpenStreetMap street tiles (no API key). explore.css softens them a little so the colored lines stand out.
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const NYC_CENTER = [40.7128, -73.95];

function featureLines(feature) {
  const raw = feature?.geometry?.coordinates || [];
  return feature?.geometry?.type === 'MultiLineString' ? raw : [raw];
}

const validPoint = point => Array.isArray(point) && point.length >= 2 && Number.isFinite(point[0]) && Number.isFinite(point[1]);
const hasCoordinates = item => Number.isFinite(item?.latitude) && Number.isFinite(item?.longitude);
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

export default function TransitMap({ data, mode = 'subway', routeId = '', selectedId, onSelect, vehicles = [], labels = {} }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layersRef = useRef(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  // Create the Leaflet map once.
  useEffect(() => {
    const map = L.map(containerRef.current, { center: NYC_CENTER, zoom: 11, minZoom: 9, maxZoom: 18, zoomControl: false });
    L.control.zoom({ position: 'topright', zoomInTitle: labels.zoomIn || 'Zoom in', zoomOutTitle: labels.zoomOut || 'Zoom out' }).addTo(map);
    L.tileLayer(TILE_URL, { attribution: ATTRIBUTION, maxZoom: 19 }).addTo(map);
    layersRef.current = { lines: L.layerGroup().addTo(map), points: L.layerGroup().addTo(map), selected: L.layerGroup().addTo(map), vehicles: L.layerGroup().addTo(map), focus: null, autoHide: false };
    mapRef.current = map;
    // On the whole-network view, station dots would cover the lines; show them once zoomed in.
    map.on('zoomend', () => {
      const layers = layersRef.current;
      if (!layers) return;
      const show = !layers.autoHide || map.getZoom() >= 13;
      if (show && !map.hasLayer(layers.points)) layers.points.addTo(map);
      if (!show && map.hasLayer(layers.points)) map.removeLayer(layers.points);
    });
    // The panel can change size after mount (fonts, layout); keep tiles filling it.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => map.invalidateSize());
    observer?.observe(containerRef.current);
    return () => {
      observer?.disconnect();
      mapRef.current = null; layersRef.current = null;
      map.stop();
      map.remove();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const highlighting = mode === 'subway' && Boolean(routeId);

  // Route lines: all lines in their MTA colors; when one route is chosen, the rest fade.
  useEffect(() => {
    const map = mapRef.current, layers = layersRef.current;
    if (!map || !layers) return;
    layers.lines.clearLayers();
    const focus = L.latLngBounds([]);
    const features = data?.geometry?.features || [];
    // F and FX (6 and 6X, 7 and 7X) count as one line.
    const onRoute = feature => lineOf(feature?.properties?.route_id) === lineOf(routeId);
    const ordered = highlighting ? [...features.filter(f => !onRoute(f)), ...features.filter(onRoute)] : features;
    for (const feature of ordered) {
      const route = feature?.properties?.route_id || '';
      const active = !highlighting || lineOf(route) === lineOf(routeId);
      for (const line of featureLines(feature)) {
        const latlngs = line.filter(validPoint).map(([lng, lat]) => [lat, lng]);
        if (latlngs.length < 2) continue;
        L.polyline(latlngs, { color: routeColor(route, mode), weight: highlighting && active ? 6 : 3.5, opacity: active ? 0.95 : 0.18, interactive: false, lineCap: 'round', lineJoin: 'round' }).addTo(layers.lines);
        if (active) for (const point of latlngs) focus.extend(point);
      }
    }
    if (mode === 'bus') for (const item of data?.stops || []) if (hasCoordinates(item)) focus.extend([item.latitude, item.longitude]);
    layers.focus = focus.isValid() ? focus : null;
    if (!layers.focus) return;
    // Open one zoom step closer than "fit everything", centered on the middle of the stations,
    // so long routes (A to Far Rockaway, Staten Island Railway) don't squeeze the busy core. ⤢ shows it all.
    const stations = [...(data?.stations || []), ...(data?.stops || [])].filter(hasCoordinates)
      .filter(item => !highlighting || item.routes?.some(route => lineOf(route) === lineOf(routeId)));
    if (stations.length < 3) { map.fitBounds(layers.focus, { padding: [24, 24], maxZoom: 15 }); return; }
    const median = values => { const sorted = [...values].sort((x, y) => x - y); return sorted[Math.floor(sorted.length / 2)]; };
    const center = [median(stations.map(item => item.latitude)), median(stations.map(item => item.longitude))];
    const zoom = Math.min(15, map.getBoundsZoom(layers.focus, false, L.point(24, 24)) + 1);
    map.setView(center, zoom);
  }, [data, mode, routeId, highlighting]);

  // Stations and stops: small dots with a name on hover; the chosen one is larger with a fixed label.
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;
    layers.points.clearLayers();
    layers.selected.clearLayers();
    layers.autoHide = !highlighting && mode === 'subway';
    const entities = [...(data?.stations || []), ...(data?.stops || [])].filter(hasCoordinates);
    const shown = highlighting ? entities.filter(item => item.routes?.some(route => lineOf(route) === lineOf(routeId))) : entities;
    for (const entity of shown) {
      const isSelected = entity.id === selectedId;
      const marker = L.circleMarker([entity.latitude, entity.longitude], {
        radius: isSelected ? 8 : highlighting || mode === 'bus' ? 4 : 2.5,
        color: '#173f31', weight: isSelected ? 3 : highlighting || mode === 'bus' ? 1.5 : 1, fillColor: isSelected ? '#f5cc27' : '#ffffff', fillOpacity: 1,
      });
      marker.bindTooltip(escapeHtml(entity.name), { direction: 'right', offset: [8, 0], permanent: isSelected, className: isSelected ? 'map-tooltip selected' : 'map-tooltip' });
      marker.on('click', () => onSelectRef.current?.(entity));
      marker.addTo(isSelected ? layers.selected : layers.points);
    }
    mapRef.current?.fire('zoomend');
  }, [data, mode, routeId, highlighting, selectedId]);

  // Keep the chosen station in view when it is picked from the list.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedId) return;
    const entity = [...(data?.stations || []), ...(data?.stops || [])].find(item => item.id === selectedId);
    if (hasCoordinates(entity) && !map.getBounds().pad(-0.1).contains([entity.latitude, entity.longitude])) map.panTo([entity.latitude, entity.longitude]);
  }, [data, selectedId]);

  // Live bus positions as blue squares.
  useEffect(() => {
    const layers = layersRef.current;
    if (!layers) return;
    layers.vehicles.clearLayers();
    for (const vehicle of vehicles) {
      if (!hasCoordinates(vehicle)) continue;
      L.marker([vehicle.latitude, vehicle.longitude], { icon: L.divIcon({ className: 'map-bus-icon', iconSize: [16, 16], html: '<span aria-hidden="true"></span>' }), keyboard: false, zIndexOffset: 500 })
        .bindTooltip(escapeHtml(`${labels.bus || 'Bus'} ${vehicle.id}`), { direction: 'top', offset: [0, -8], className: 'map-tooltip' })
        .addTo(layers.vehicles);
    }
  }, [vehicles, labels.bus]);

  function fitRoute() {
    const map = mapRef.current, focus = layersRef.current?.focus;
    if (map && focus) map.fitBounds(focus, { padding: [24, 24], maxZoom: 15 });
  }

  return <div className="map-leaflet">
    <div ref={containerRef} className="map-canvas" role="region" aria-label="Transit route map. Use the + and − buttons or scroll to zoom, drag to move." />
    <button type="button" className="map-fit" onClick={fitRoute} title={labels.resetView || 'Fit route'} aria-label={labels.resetView || 'Fit route'}>⤢</button>
  </div>;
}
