import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../../components/ui/Icon.jsx';
import { AtlasPagination } from './AtlasPagination.jsx';
import { atlasCoordinates, atlasPage, atlasResults, buildFootprintAtlas } from './footprintAtlas.js';
import './footprint-atlas.css';

const FootprintsMap = lazy(() => import('./FootprintsMap.jsx'));
const cleanSelection = { city: '', visit: '', room: '' };
const resultName = (item) => [item.label, item.tripTitle, item.latest].filter(Boolean).join(' · ');

function TextAction({ children, onClick, icon, className = '', ...props }) {
  return <button type="button" className={`atlas-link ${className}`} onClick={onClick} {...props}>
    {icon && <Icon name={icon} size={17} />}{children}
  </button>;
}

function Results({ items, onSelect, names, label, selected, recent = false }) {
  return <ul className="atlas-results" aria-label={label}>{items.map((item) => {
    const city = item.kind === 'city';
    const cityName = [item.label, names?.has(item.label) ? item.country : '', item.tripCount + ' 趟旅行'].filter(Boolean).join(' · ');
    const description = city
      ? [item.country, item.tripCount + ' 趟旅行']
      : [item.city || '待整理', item.tripTitle, item.latest];
    return <li key={item.kind + item.key}><button className="atlas-result" type="button" onClick={() => onSelect(item)} aria-current={item.key === selected ? true : undefined} data-journal-focus={item.kind + ':' + item.key} aria-label={city ? cityName : resultName(item)}>
      {recent ? <span className="atlas-thumbnail" aria-hidden="true" />
        : <span className={`atlas-symbol ${city ? 'atlas-symbol-city' : ''}`}><Icon name={city ? 'map' : 'location'} size={20} /></span>}
      <span className="atlas-result-name"><strong>{item.label}</strong><small>{description.filter(Boolean).join(' · ')}</small></span>
      <span className="atlas-count">{city && <>{item.places.length} 筆</>}<Icon name="chevronRight" size={16} /></span>
    </button></li>;
  })}</ul>;
}

function SearchBox({ query, onChange, scoped }) {
  return <label className="atlas-search"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></svg>
    <input type="search" aria-label={scoped ? '搜尋城內到訪' : '搜尋足跡'} placeholder={scoped ? '搜尋這座城市的地點、旅程或日期' : '搜尋城市、地點、旅程或日期'} value={query} onChange={(e) => onChange(e.target.value)} />
  </label>;
}

function ResultGroups({ items, ...rest }) {
  const cities = items.filter((item) => item.kind === 'city');
  const places = items.filter((item) => item.kind === 'place');
  if (!cities.length || !places.length) return <Results {...rest} items={items} />;
  return <><h4 className="atlas-group-heading">城市</h4><Results {...rest} items={cities} label="城市結果" />
    <h4 className="atlas-group-heading">地點</h4><Results {...rest} items={places} label="地點結果" /></>;
}

function PlaceDetail({ place, city, assigned, renderPhotos, onCollect, onOpenMemory, onEdit, onBack }) {
  const heading = useRef(null);
  useEffect(() => {
    if (window.matchMedia?.('(max-width: 899px)').matches) heading.current?.focus({ preventScroll: true });
  }, [place.key]);
  return <section className="atlas-detail" aria-labelledby="footprint-place-title">
    <TextAction icon="arrowLeft" onClick={onBack}>返回{city?.city || '足跡清單'}</TextAction>
    <div className="atlas-title"><div><p className="atlas-date">{[place.city || '待整理', place.latest].filter(Boolean).join(' · ')}</p>
      <h2 id="footprint-place-title" ref={heading} tabIndex={-1}>{place.name}</h2></div></div>
    <p className="atlas-origin"><Icon name="book" size={17} />{place.tripTitle}</p>
    {place.note && <p className="atlas-place-note">{place.note}</p>}
    {renderPhotos?.(place.roomId, [place])}
    <div className="atlas-actions"><TextAction className="atlas-primary" icon="bookmark" data-journal-focus="collect-selected-visit" onClick={() => onCollect(place)}>收藏這個地點</TextAction>
      <TextAction icon="book" data-journal-focus="open-selected-memory" onClick={() => onOpenMemory(place.roomId)}>重溫這趟旅行</TextAction>
      <TextAction icon="edit" onClick={() => onEdit(place.roomId, 'visits', place.visitId)}>{assigned ? '編輯景點' : '整理地點'}</TextAction></div>
  </section>;
}

function MapPanel({ items, kind, compact, selectItem, isOnline, heading, onExpand }) {
  const points = useMemo(() => items.flatMap((item) => {
    const position = atlasCoordinates(item); return position ? [{ item, position }] : [];
  }), [items]);
  if (compact && points.length === 0) return null;
  return <section className={compact ? 'atlas-panel atlas-compact' : 'atlas-panel'} aria-label={heading}>
    <div className="atlas-subhead"><h3><Icon name="map" size={17} />{heading}</h3>
      {compact && <TextAction data-journal-focus="expand-atlas-map" onClick={onExpand}>展開地圖<Icon name="chevronRight" size={15} /></TextAction>}</div>
    <Suspense fallback={<p role="status" className="atlas-notice">正在展開地圖…</p>}>
      <FootprintsMap points={points} kind={kind} onSelect={selectItem} isOnline={isOnline} compact={compact} />
    </Suspense>
  </section>;
}

function SourceTrips({ city, memories, onOpenMemory, onEdit }) {
  const [expanded, setExpanded] = useState(false);
  const [page, setPage] = useState(1);
  const pageData = atlasPage(city.tripIds, page);
  const trips = <><ul>{pageData.items.map((id) => {
    const memory = memories[id];
    return <li className="atlas-source" key={id}>
      <div><h4>{memory.title || id}</h4><small>{[memory.startDate, memory.endDate !== memory.startDate && memory.endDate].filter(Boolean).join(' — ')}</small></div>
      <div className="atlas-actions"><TextAction onClick={() => onOpenMemory(id)} data-journal-focus={`atlas-source:${id}`} icon="book">重溫這趟旅行</TextAction>
        <TextAction onClick={() => onEdit(id, 'visits')} icon="edit">{city.places.some((p) => p.roomId === id) ? '編輯景點' : '補上景點'}</TextAction></div>
    </li>;
  })}</ul><AtlasPagination {...pageData} onPage={setPage} /></>;
  if (!city.places.length) return <div className="atlas-sources"><p className="atlas-note">城市已留下，景點可以慢慢補。</p>{trips}</div>;
  return <div className="atlas-sources"><TextAction aria-expanded={expanded} onClick={() => setExpanded(!expanded)} icon="book">查看 {city.tripCount} 趟來源旅行</TextAction>{expanded && trips}</div>;
}

export function FootprintsPage({ memories = {}, route = {}, onRoute, onBack, onEdit, onOpenMemory, onOpenMemories, onCollectCity, onCollectVisit, renderPhotos, isOnline = true }) {
  const atlas = useMemo(() => buildFootprintAtlas(memories), [memories]);
  const names = useMemo(() => {
    const seen = new Set(); const repeats = new Set();
    for (const city of atlas.cities) { if (seen.has(city.label)) repeats.add(city.label); seen.add(city.label); }
    return repeats;
  }, [atlas]);
  const query = route.query || '';
  const searching = Boolean(query.trim());
  const selectedCity = atlas.byCity.get(route.city);
  const selectedPlace = atlas.byVisit.get(JSON.stringify([route.room, route.visit]));
  const mode = route.atlas || (selectedPlace && !selectedCity && !searching ? 'places' : '');
  const overview = !mode && !searching && !selectedCity;
  const openCity = (item) => onRoute({ city: item.id, visit: '', room: '', page: '', query: '' });
  const selectItem = (item) => {
    if (item.kind === 'city') openCity(item);
    else onRoute({ visit: item.visitId, room: item.roomId }, { replace: Boolean(selectedPlace) });
  };
  const back = (patch) => onBack ? onBack(patch) : onRoute(patch);
  const changeMode = (atlasMode) => onRoute({ atlas: atlasMode, ...cleanSelection, page: '' });
  const changePage = (page) => onRoute({ page: String(page) }, { replace: true });
  const filtered = atlasResults(atlas, selectedCity, mode, query);
  const page = atlasPage(filtered, route.page);
  const heading = mode === 'cities' ? '全部城市' : mode === 'places' ? '全部地點' : mode === 'unsorted' ? '待整理' : mode === 'map' ? '地圖上的城市' : '搜尋結果';
  const empty = !atlas.cities.length && !atlas.places.length;
  const missing = (route.visit || route.room) && !selectedPlace || route.city && !selectedCity;

  if (missing) return <section className="footprint-atlas"><h2>這筆足跡目前不存在</h2><TextAction onClick={() => onRoute({ ...cleanSelection, page: '' })}>返回足跡清單</TextAction></section>;
  const detail = selectedPlace && <PlaceDetail place={selectedPlace} city={selectedCity} assigned={atlas.byCity.has(selectedPlace.cityId)}
    renderPhotos={renderPhotos} onCollect={onCollectVisit} onOpenMemory={onOpenMemory} onEdit={onEdit} onBack={() => back({ visit: '', room: '' })} />;
  const layoutClass = detail ? 'atlas-layout atlas-has-detail' : 'atlas-layout';
  const sectionClass = detail ? 'footprint-atlas atlas-reading' : 'footprint-atlas';
  const updateSearch = (value) => onRoute({ query: value, atlas: mode === 'map' ? '' : mode, page: '' }, { replace: true });
  if (selectedCity) return <section className={sectionClass} aria-label={selectedCity.city + '的旅行紀錄'}>
    <TextAction className="atlas-source-heading" icon="arrowLeft" onClick={() => back(cleanSelection)}>返回足跡清單</TextAction>
    <div className="atlas-title atlas-source-heading"><div><p className="atlas-date">{selectedCity.country}</p><h2>{selectedCity.city}</h2>
      <p className="atlas-summary">{selectedCity.tripCount} 趟旅行 · {selectedCity.places.length} 筆到訪 · {selectedCity.years.join('、')}</p></div>
      <TextAction icon="bookmark" data-journal-focus="collect-city" onClick={() => onCollectCity(selectedCity)}>收藏這座城市</TextAction></div>
    <div className={layoutClass}>
      <div className="atlas-body" data-journal-scroll="atlas-index">{selectedCity.places.length > 0 && <SearchBox scoped query={query} onChange={updateSearch} />}<div className="atlas-subhead"><h3>走過的地方</h3></div>
        {searching && !page.total ? <p className="atlas-notice">沒有符合的足跡。</p> : <Results items={page.items} onSelect={selectItem} label="城市到訪" selected={selectedPlace?.key} />}<AtlasPagination {...page} onPage={changePage} />
        <SourceTrips key={selectedCity.id} city={selectedCity} memories={memories} onOpenMemory={onOpenMemory} onEdit={onEdit} />
      </div>
      {detail || (!searching && selectedCity.places.length > 0 && <div className="atlas-map-slot"><MapPanel key={selectedCity.id} items={selectedCity.places} kind="place" compact={mode !== 'map'} selectItem={selectItem} isOnline={isOnline} heading="城內地點地圖" onExpand={() => onRoute({ atlas: 'map' })} />
        {mode === 'map' && <TextAction icon="arrowLeft" onClick={() => back({ atlas: '' })}>收合地圖</TextAction>}</div>)}
    </div>
  </section>;

  return <section className={sectionClass} aria-label="足跡索引">
    <div className="atlas-title atlas-source-heading"><div><h2 id="footprints-title">我的足跡</h2>
      {!empty && !overview && <p className="atlas-summary">{atlas.cities.length} 座城市 · {atlas.places.length} 筆到訪</p>}</div></div>
    {empty ? <div className="atlas-empty"><Icon name="map" size={30} /><h3>第一個足跡，從一趟旅行開始</h3>
      <p>在回憶裡確認去過的城市或地點，就能在這裡找到。</p><TextAction className="atlas-primary" onClick={onOpenMemories}>前往旅行回憶</TextAction></div> : <>
      {overview && <div className="atlas-overview">
        <p><span>{atlas.cities.length} 座城市</span> <span><strong>{atlas.places.length}</strong> 筆到訪</span></p>
        {atlas.cities.length > 0 && <TextAction data-journal-focus="all-atlas-cities" onClick={() => changeMode('cities')}>全部城市<Icon name="chevronRight" size={15} /></TextAction>}
      </div>}
      <div className="atlas-source-heading"><SearchBox query={query} onChange={updateSearch} /></div>
      {(searching || mode) && <div className="atlas-actions atlas-filters atlas-source-heading">
        <TextAction icon="arrowLeft" onClick={() => onRoute({ ...cleanSelection, atlas: '', page: '', query: '' })}>返回清單</TextAction>
        {searching && <>{[['', '全部'], ['cities', '城市'], ['places', '地點']].map(([value, label]) => <TextAction key={value} aria-pressed={mode === value} onClick={() => changeMode(value)}>{label}</TextAction>)}</>}
      </div>}
      <div className={layoutClass}>
        <div className="atlas-body" data-journal-scroll="atlas-index">{overview ? <>
          <div className="atlas-subhead">
            {atlas.cities.length > 0 && <h3>最近到訪</h3>}
            <TextAction data-journal-focus="all-atlas-places" onClick={() => changeMode('places')} icon="location">全部地點</TextAction>
          </div>
          {atlas.cities.length > 0 && <Results recent items={atlas.cities.slice(0, 3)} names={names} onSelect={selectItem} label="最近三座到訪城市" />}
          {atlas.unassigned.length > 0 && <TextAction data-journal-focus="unsorted-atlas" onClick={() => changeMode('unsorted')} icon="clipboard" aria-label="待整理">待整理 <span>{atlas.unassigned.length}</span></TextAction>}
        </> : <><div className="atlas-subhead"><h3>{heading}</h3><span aria-live="polite">{page.total} 筆</span></div>
          {mode === 'unsorted' && <p className="atlas-note">選取地點後，可以補上所屬城市。</p>}
          {page.items.length ? <ResultGroups items={page.items} names={names} onSelect={selectItem} label={heading} selected={selectedPlace?.key} /> : <p className="atlas-notice">沒有符合的足跡。</p>}
          <AtlasPagination {...page} onPage={changePage} /></>}</div>{detail}
        {!detail && (overview || mode === 'map') && <div className="atlas-map-slot"><MapPanel items={atlas.cities} kind="city" compact={overview} selectItem={selectItem} isOnline={isOnline} heading="城市地圖" onExpand={() => changeMode('map')} /></div>}
      </div></>}
  </section>;
}
