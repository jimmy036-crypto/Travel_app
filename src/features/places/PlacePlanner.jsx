import React, { useState } from 'react';
import { AdvancedMarker } from '@vis.gl/react-google-maps';
import { Button } from '../../components/ui/Button.jsx';
import { Icon } from '../../components/ui/Icon.jsx';
import { ResponsiveBottomSheet } from '../../components/ResponsiveBottomSheet.jsx';
import { SearchBox } from '../../components/UIComponents.jsx';
import { getDayDisplay } from '../../helpers.js';
import { activeCollections } from '../memories/collectionModel.js';
import { useTravelJournal } from '../memories/useTravelJournal.js';
import { collectionPlace, scheduledOn } from './plannerModel.js';
import './placePlanner.css';

export function PendingPlacesButton({ planner }) {
  return <Button size="sm" variant="ghost" aria-label="待安排" onClick={() => planner.open()} leadingIcon={<Icon name="bookmark" size={16} />}>
    待安排{planner.pending.length ? ` ${planner.pending.length}` : ''}
  </Button>;
}

export function PendingMarkers({ planner }) {
  return planner.pending.filter((item) => Number.isFinite(item.lat) && Number.isFinite(item.lng)).map((item) =>
    <AdvancedMarker key={item.id} position={{ lat: item.lat, lng: item.lng }} zIndex={4} onClick={() => planner.open(item.id)}>
      <button type="button" className="waiting-pin" onClick={() => planner.open(item.id)} title={`待安排 · ${item.name}`} aria-label={`待安排 · ${item.name}`}>
        <Icon name="bookmark" size={16} />
      </button>
    </AdvancedMarker>);
}

function Placement({ planner, day, setDay, position, setPosition, minutes, setMinutes }) {
  const { t, itinerary, startDate } = planner;
  const field = `${t.inputBg} ${t.cardBorder} ${t.mainText}`;
  return <div className="waiting-placement">
    <label>加入日期
      <select className={field} value={day} onChange={(e) => { setDay(e.target.value); setPosition(''); }}>
        {Object.keys(itinerary).map((id) =>
          <option value={id} key={id}>{id} · {getDayDisplay(id, startDate).dateStr}</option>)}
      </select>
    </label>
    <label>插入位置
      <select className={field} value={position} onChange={(e) => setPosition(e.target.value)}>
        <option value="">行程最後</option>
        {(itinerary[day] || []).map((p) =>
          <React.Fragment key={p.id}>
            <option value={`-${p.id}`}>{p.customName || p.name} 前</option>
            <option value={`+${p.id}`}>{p.customName || p.name} 後</option>
          </React.Fragment>)}
      </select>
    </label>
    <div className="waiting-duration" role="group" aria-label="停留分鐘">
      <label>停留
        <input type="number" min="0" max="1440" step="1" inputMode="numeric" placeholder="分鐘" className={field}
          value={minutes} aria-label="自訂停留分鐘" onChange={(e) => setMinutes(e.target.value)} />
      </label>
      {['30', '60', '90'].map((n) => <button key={n} type="button" className={field} aria-pressed={minutes === n}
        onClick={() => setMinutes(minutes === n ? '' : n)}>{n} 分</button>)}
    </div>
  </div>;
}

function validDuration(value) {
  return value === '' || (/^\d+$/.test(value) && Number(value) <= 1440);
}

export function PlanningSearch({ planner, dayId, onAddPlace }) {
  const { t, stay } = planner;
  const [options, setOptions] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [targetDay, setDay] = useState(dayId);
  const day = planner.itinerary[targetDay] ? targetDay : dayId;
  const [position, setPosition] = useState('');
  const valid = validDuration(stay);
  const add = async (id, result, placeId) => {
    if (waiting) return planner.save({ ...result, place_id: placeId });
    if (!valid) return false;
    const added = await onAddPlace(day, result, placeId, { position, stay });
    if (added) setPosition('');
    return added;
  };
  return <div className="waiting-search">
    <div className="waiting-combo">
      <SearchBox dayId={dayId} onAddPlace={add} t={t} />
      <button type="button" className={`waiting-settings ${t.cardBorder} ${t.mainText}`} aria-expanded={options}
        aria-label={`新增 ${dayId} 景點選項`} onClick={() => setOptions(!options)}>
        <Icon name={waiting ? 'bookmark' : 'clock'} size={16} />
        {waiting ? '待安排' : position || day !== dayId ? day : stay ? `${stay} 分` : '選項'}
      </button>
    </div>
    {options && <div className={`waiting-config ${t.mainText} ${t.cardBorder}`}>
      <div className="waiting-switch">
        <button type="button" aria-pressed={!waiting} onClick={() => setWaiting(false)}>加入行程</button>
        <button type="button" aria-pressed={waiting} onClick={() => setWaiting(true)}>先放待安排</button>
      </div>
      {waiting ? <p className={t.subText}>搜尋選取後加入這趟旅程的共用待安排清單。</p>
        : <Placement planner={planner} day={day} setDay={setDay} position={position} setPosition={setPosition}
          minutes={stay} setMinutes={planner.setStay} />}
      {!waiting && !valid && <p role="alert">請輸入 0 至 1440 的整數分鐘。</p>}
      <Button size="sm" disabled={!waiting && !valid} onClick={() => setOptions(false)}>完成設定</Button>
    </div>}
  </div>;
}

function PrivatePicker({ planner, onDone }) {
  const { collections, memories, loading, error, retry } = useTravelJournal(planner.accountUid, planner.active);
  const lists = activeCollections(collections);
  const [selected, setSelected] = useState('');
  const [checked, setChecked] = useState([]);
  const current = selected ? lists.find((list) => list.id === selected) : lists[0];
  const items = Object.entries(current?.items || {});
  if (loading) return <p role="status">讀取個人收藏中…</p>;
  if (error) return <p role="alert">{error}<Button onClick={retry}>重試</Button></p>;
  if (!current) return <p>{selected ? '這份收藏已移除，請重新選擇。' : '尚未建立收藏。'}</p>;
  const picked = items.filter(([id]) => checked.includes(id));
  const add = async () => {
    if (await planner.save(picked.map(([, item]) => collectionPlace(item, memories)))) onDone();
  };
  return <>
    <select aria-label="選擇個人收藏" className={`${planner.t.inputBg} ${planner.t.cardBorder}`} value={current.id}
      onChange={(e) => { setSelected(e.target.value); setChecked([]); }}>
      {lists.map((list) => <option key={list.id} value={list.id}>{list.title}</option>)}
    </select>
    <p className={planner.t.subText}>只分享勾選的地點名稱、城市和座標。個人筆記不會公開。</p>
    <div className="waiting-rows">
      {items.map(([id, item]) => <label key={id} className={planner.t.cardBorder}>
        <input type="checkbox" checked={checked.includes(id)} onChange={() => setChecked(toggle(checked, id))} />
        <span>{item.name}<small className={planner.t.subText}>{item.city}</small></span>
      </label>)}
      {!items.length && <p>這份收藏還沒有地點。</p>}
    </div>
    <Button variant="primary" disabled={!picked.length || !planner.active} loading={planner.busy} onClick={add}>
      加入待安排{picked.length ? `（${picked.length}）` : ''}
    </Button>
  </>;
}

function toggle(ids, id) {
  return ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id];
}

function PendingList({ planner }) {
  const { pending, currentDay, t, active, busy, opened, uid } = planner;
  const [ids, setIds] = useState(opened ? [opened] : []);
  const [day, setDay] = useState(currentDay);
  const [position, setPosition] = useState('');
  const [minutes, setMinutes] = useState('');
  const [name, setName] = useState('');
  const [indoor, setIndoor] = useState(false);
  const picked = pending.filter((item) => ids.includes(item.id));
  const schedule = async () => {
    if (await planner.schedule(picked, day, position, minutes, true)) planner.close();
  };
  return <>
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (name.trim() && await planner.save({ name: name.trim() }, indoor)) {
        setName('');
        setIndoor(false);
      }
    }}>
      <input required type="text" maxLength={160} value={name} placeholder="輸入景點名稱" aria-label="待安排景點名稱"
        onChange={(e) => setName(e.target.value)} className={`${t.inputBg} ${t.cardBorder}`} />
      <Button type="submit" size="sm" disabled={!name.trim() || busy || !active}>新增</Button>
    </form>
    <label className="waiting-indoor">
      <input type="checkbox" checked={indoor} onChange={() => setIndoor(!indoor)} />室內備案
    </label>
    <div className="waiting-rows">
      {!pending.length && <p className={t.subText}>先記下想去的地點，或從地圖和搜尋選項加入。</p>}
      {pending.map((item) => {
        const duplicate = scheduledOn(item, planner.itinerary);
        const votes = Object.values(item.votes || {}).filter(Boolean).length;
        return <div key={item.id} className={t.cardBorder}>
          <label>
            <input type="checkbox" checked={ids.includes(item.id)} onChange={() => setIds(toggle(ids, item.id))}
              aria-label={`選擇${item.name}`} />
            <span>{item.name}{item.indoor && <small>室內備案</small>}
              {duplicate && <small>已排入 {duplicate}</small>}
              {item.address && <small className={t.subText}>{item.address}</small>}</span>
          </label>
          {uid && <button type="button" className="waiting-heart" aria-pressed={!!item.votes?.[uid]}
            disabled={busy || !active} aria-label={`我也想去${item.name}，${votes} 票`} onClick={() => planner.vote(item)}>
            <Icon name="heart" size={18} />{votes}
          </button>}
          <Button variant="ghost" size="icon" aria-label={`移除${item.name}`} disabled={busy || !active}
            onClick={() => planner.remove(item)}><Icon name="trash" size={17} /></Button>
        </div>;
      })}
    </div>
    {picked.length > 0 && <>
      <Placement planner={planner} day={day} setDay={setDay} position={position} setPosition={setPosition}
        minutes={minutes} setMinutes={setMinutes} />
      {!validDuration(minutes) && <p role="alert">請輸入 0 至 1440 的整數分鐘。</p>}
      <Button variant="primary" disabled={!active || !planner.itinerary[day] || !validDuration(minutes)} loading={busy}
        onClick={schedule}>排入 {day}（{picked.length}）</Button>
    </>}
  </>;
}

export function PlacePlannerSheet({ planner }) {
  const [importing, setImporting] = useState(false);
  const { t, accountUid, active, busy, close } = planner;
  return <ResponsiveBottomSheet labelledBy="waiting-title" initialFocusSelector="#waiting-title"
    onClose={() => { if (!busy) close(); }} panelClassName={`waiting-sheet ${t.modalBg} ${t.cardBorder} ${t.mainText}`}>
    <header>
      <h2 tabIndex={-1} id="waiting-title">{importing ? '從收藏加入' : '待安排'}</h2>
      {accountUid && <Button size="sm" disabled={busy} onClick={() => setImporting(!importing)}>
        {importing ? '返回清單' : '從收藏加入'}
      </Button>}
      <Button size="sm" variant="ghost" disabled={busy} onClick={close}>關閉</Button>
    </header>
    {!active && <p role="status">恢復連線後即可編輯。</p>}
    {importing && accountUid ? <PrivatePicker key={accountUid} planner={planner} onDone={() => setImporting(false)} />
      : <PendingList planner={planner} />}
  </ResponsiveBottomSheet>;
}
