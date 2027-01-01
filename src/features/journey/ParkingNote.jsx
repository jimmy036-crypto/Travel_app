import React, { useState } from 'react';
import { ResponsiveBottomSheet } from '../../components/ResponsiveBottomSheet.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { prepareCover } from '../memories/coverPhoto.js';
import { navigationUrl } from './journeyModel.js';

export function ParkingNote({ journey, plan, onClose, t }) {
  const { parking, setParking, remaining } = journey;
  const [note, setNote] = useState(parking?.note || '');
  const [location, setLocation] = useState(parking?.location);
  const [photo, setPhoto] = useState(parking?.photo || '');
  const [duration, setDuration] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const locate = () => {
    if (!navigator.geolocation) { setError('目前無法定位，可改用車位備註。'); return; }
    setBusy(true);
    setError('');
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setLocation({ lat: coords.latitude, lng: coords.longitude });
      setBusy(false);
    }, () => { setBusy(false); setError('無法定位，請檢查位置權限或填寫車位。'); },
    { timeout: 10000, enableHighAccuracy: true });
  };
  const pick = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = '';
    setBusy(true);
    setError('');
    try { setPhoto(await prepareCover(file)); }
    catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  };
  const save = () => {
    const until = duration === '' ? parking?.until : duration === '0' ? null : Date.now() + Number(duration) * 60000;
    if (setParking({ note: note.trim(), photo, location, until })) onClose();
  };
  return <ResponsiveBottomSheet labelledBy="parking-note" onClose={onClose} panelClassName={t.modalBg}>
    <div className={`journey-sheet ${t.mainText}`}>
      <div className="journey-row"><h2 id="parking-note">我的停車位置</h2><Button onClick={onClose}>關閉</Button></div>
      <div className="journey-actions">
        <Button disabled={busy} onClick={locate}>記下目前位置</Button>
        {plan?.location && <Button disabled={busy} onClick={() => { setLocation(plan.location); setNote(plan.name || ''); }}>用已選停車場</Button>}
        {location && <a className="journey-link" target="_blank" rel="noreferrer" href={navigationUrl(location, true)}>步行回車位</a>}
      </div>
      {location && <p>已取得位置 {Number(location.lat).toFixed(5)}, {Number(location.lng).toFixed(5)}</p>}
      <label>樓層與車位<input maxLength={100} value={note} onChange={e => setNote(e.target.value)} placeholder="例如 B2 黃區 036" /></label>
      <label>車位照片<input type="file" disabled={busy} accept="image/jpeg,image/png,image/webp,image/heic,image/heif" onChange={pick} /></label>
      {photo && <><img alt="車位照片" src={`data:image/jpeg;base64,${photo}`} className="max-h-60 rounded-xl object-contain" />
        <Button disabled={busy} variant="ghost" onClick={() => setPhoto('')}>移除照片</Button></>}
      <label>停車計時<select value={duration} onChange={e => setDuration(e.target.value)}>
        <option value="">{remaining == null ? '不計時' : remaining > 0 ? `還有 ${remaining} 分鐘` : '停車時間已到'}</option>
        {[30, 60, 90, 120, 180, 240].map(n => <option key={n} value={n}>從現在起 {n} 分鐘</option>)}
        {remaining != null && <option value="0">取消計時</option>}
      </select></label>
      <p className={t.subText}>僅存本機，登出時清除。倒數只在旅程畫面提醒。</p>
      {error && <p role="alert">{error}</p>}
      <div className="journey-actions">
        {parking && <Button variant="ghost" onClick={() => { if (setParking(null)) onClose(); }}>已取車並清除</Button>}
        <Button variant="primary" disabled={busy || (!location && !photo && !note.trim() && !Number(duration) && remaining == null)} onClick={save}>儲存停車位置</Button>
      </div>
    </div>
  </ResponsiveBottomSheet>;
}
