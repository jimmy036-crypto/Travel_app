import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { divIcon, latLngBounds } from 'leaflet';
import { GeoJSON, MapContainer, Marker, Pane, TileLayer, Tooltip, ZoomControl, useMap, useMapEvents } from 'react-leaflet';
import { AtlasPagination } from './AtlasPagination.jsx';
import { atlasPage, clusterAtlasPoints } from './footprintAtlas.js';
import land from './atlas-land.json';
import 'leaflet/dist/leaflet.css';

const describe = (item) => [item.label, item.kind === 'city' ? item.country : item.tripTitle, item.latest].filter(Boolean).join(' · ');

function MapPoints({ points, kind, compact, onSelect, onOverlap }) {
  const map = useMap();
  const [viewport, setViewport] = useState(() => ({ bounds: map.getBounds(), zoom: map.getZoom() }));
  const updateViewport = () => setViewport({ bounds: map.getBounds(), zoom: map.getZoom() });
  useMapEvents({ moveend: updateViewport, resize: updateViewport });
  useEffect(() => {
    map.invalidateSize({ pan: false });
    const maxZoom = compact ? (kind === 'city' ? 6 : 9) : (kind === 'city' ? 10 : 15);
    const padding = compact ? [12, 12] : [28, 28];
    if (points.length) map.fitBounds(points.map((point) => point.position), { padding, maxZoom, animate: false });
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map, points, kind, compact]);
  const groups = useMemo(() => {
    const visible = viewport.bounds.pad(.15);
    return clusterAtlasPoints(points.filter((point) => visible.contains(point.position)), (position) => map.project(position, viewport.zoom), compact ? 44 : 52);
  }, [points, map, viewport, compact]);
  const unit = kind === 'city' ? '座城市' : '筆到訪';
  return groups.map(({ anchor, points: members }) => {
    const many = members.length > 1;
    const label = many ? `${members.length} ${unit}，展開` : describe(anchor.item);
    const icon = divIcon({
      className: many ? 'atlas-marker atlas-marker-group' : 'atlas-marker',
      html: many ? `<span aria-hidden="true">${members.length}</span>` : '<span aria-hidden="true">●</span>',
      iconSize: [44, 44], iconAnchor: [22, 22],
    });
    const open = (event) => {
      if (!many) { onSelect(anchor.item); return; }
      const bounds = latLngBounds(members.map((point) => point.position));
      if (bounds.getNorthEast().equals(bounds.getSouthWest(), 0) || map.getZoom() >= map.getMaxZoom()) {
        onOverlap(members.map((point) => point.item), event.target.getElement()); return;
      }
      const zoom = Math.min(map.getMaxZoom(), Math.max(map.getZoom() + 1, map.getBoundsZoom(bounds, false, [60, 60])));
      map.setView(bounds.getCenter(), zoom, { animate: false });
    };
    return <Marker key={JSON.stringify([anchor.item.key, label])} position={anchor.position} icon={icon} title={label} alt={label} keyboard
      eventHandlers={{ add: (evt) => evt.target.getElement()?.setAttribute('data-journal-focus', 'atlas-map:' + anchor.item.key), click: open, keydown: (evt) => {
        if (evt.originalEvent?.key === ' ' || evt.originalEvent?.key === 'Enter') { evt.originalEvent.preventDefault(); open(evt); }
      } }}>
      <Tooltip>{label}</Tooltip>
    </Marker>;
  });
}

export default function FootprintsMap({ points, kind, onSelect, isOnline = true, compact = false }) {
  const [tileError, setTileError] = useState(false);
  const [tileVersion, setTileVersion] = useState(0);
  const [overlap, setOverlap] = useState(null);
  const [page, setPage] = useState(1);
  const listHeading = useRef(null);
  const opener = useRef(null);
  const openOverlap = useCallback((members, marker) => {
    opener.current = marker; setOverlap(members.map((member) => member.key)); setPage(1);
  }, []);
  const closeOverlap = () => {
    setOverlap(null);
    opener.current?.focus();
  };
  useEffect(() => { if (overlap) listHeading.current?.focus(); }, [overlap]);

  const members = useMemo(() => {
    if (!overlap) return [];
    const keys = new Set(overlap); return points.filter((point) => keys.has(point.item.key)).map((point) => point.item);
  }, [overlap, points]);
  const group = atlasPage(members, page);
  if (!points.length) return <p className="atlas-notice" role="status">這些紀錄尚無座標，可在清單查看。</p>;
  return <div className="atlas-map-panel">
    <div className="journal-map atlas-map" data-testid="footprints-map" role="region" aria-label={kind === 'city' ? '確認到訪城市地圖' : '城市到訪地點地圖'}>
      <MapContainer center={points[0].position} zoom={3} maxZoom={19} minZoom={1} zoomSnap={.25} zoomControl={false} scrollWheelZoom={false}>
        <Pane name="atlas-land" style={{ zIndex: 170, pointerEvents: 'none' }}>
          <GeoJSON data={land} interactive={false} style={{ className: 'atlas-land-shape', color: '#9fae97', fillColor: '#e4ddc4', weight: .8, fillOpacity: 1 }}
            attribution='<a href="https://www.naturalearthdata.com/">Natural Earth</a>' />
        </Pane>
        {!compact && <ZoomControl position="topleft" />}
        {!compact && isOnline && <TileLayer key={tileVersion} maxZoom={19} url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' eventHandlers={{ tileerror: () => setTileError(true) }} />}
        <MapPoints points={points} kind={kind} compact={compact} onSelect={onSelect} onOverlap={openOverlap} />
      </MapContainer>
    </div>
    {!compact && !isOnline && <p className="atlas-notice" role="status">目前離線，顯示離線底圖與已載入的足跡。</p>}
    {!compact && isOnline && tileError && <div className="atlas-notice" role="status">街道底圖暫時無法載入，已顯示離線底圖。
      <button type="button" className="atlas-link" onClick={() => { setTileError(false); setTileVersion((n) => n + 1); }}>重試底圖</button>
    </div>}
    {members.length > 0 && <section className="atlas-coincident" aria-labelledby="atlas-coincident-title" onKeyDown={(event) => { if (event.key === 'Escape') closeOverlap(); }}>
      <div className="atlas-subhead"><h3 id="atlas-coincident-title" ref={listHeading} tabIndex={-1}>同一位置的{kind === 'city' ? '城市' : '到訪'}</h3>
        <button className="atlas-link" type="button" onClick={closeOverlap}>關閉選單</button></div>
      <ul>{group.items.map((item) => <li key={item.key}><button className="atlas-result" type="button" onClick={() => {
        opener.current?.focus({ preventScroll: true }); setOverlap(null); onSelect(item);
      }}>{describe(item)}</button></li>)}</ul>
      <AtlasPagination {...group} onPage={setPage} />
    </section>}
  </div>;
}
