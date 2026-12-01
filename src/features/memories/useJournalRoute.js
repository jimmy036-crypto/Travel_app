import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const VIEWS = new Set(['trips', 'memories', 'footprints', 'collections']);
const KEYS = { view: 'view', memory: 'memory', city: 'city', year: 'year', highlight: 'highlight', photo: 'photo', collection: 'collection', listQuery: 'lists', query: 'q', atlas: 'atlas', room: 'visitRoom', visit: 'visit', review: 'review', page: 'page', status: 'status' };
const EMPTY = { ...Object.fromEntries(Object.keys(KEYS).map((key) => [key, ''])), view: 'trips' };
export function readJournalRoute(search = window.location.search) {
  const params = new URLSearchParams(search);
  const route = Object.fromEntries(Object.entries(KEYS).map(([key, param]) => [key, (params.get(param) || '').slice(0, 300)]));
  route.view = VIEWS.has(route.view) ? route.view : 'trips';
  return route;
}
function routeUrl(route) {
  const params = new URLSearchParams(window.location.search);
  for (const [key, param] of Object.entries(KEYS)) {
    if (route[key] && !(key === 'view' && route[key] === 'trips')) params.set(param, route[key]);
    else params.delete(param);
  }
  const query = params.toString();
  return `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
}
function routeForAccount(uid) {
  const owner = window.history.state?.journalOwner;
  return owner && owner !== uid ? EMPTY : readJournalRoute();
}
function markCurrentEntry(uid) {
  if (uid && !window.history.state?.journalOwner) {
    window.history.replaceState({ ...window.history.state, journalOwner: uid }, '');
  }
}
export function useJournalRoute(uid) {
  const [state, setState] = useState(() => ({ uid, route: routeForAccount(uid) }));
  const previousUid = useRef(uid);
  const scrollRef = useRef(null);
  const positions = useRef(new Map());
  const currentUrl = useRef(routeUrl(state.route));
  const pendingPosition = useRef(null);
  if (state.uid !== uid) setState({ uid, route: state.uid ? EMPTY : routeForAccount(uid) });
  const rememberScroll = useCallback(() => {
    if (!scrollRef.current) return;
    const focus = document.activeElement?.closest('[data-journal-focus]')?.getAttribute('data-journal-focus');
    const panes = Object.fromEntries(Array.from(scrollRef.current.querySelectorAll('[data-journal-scroll]'),
      (node) => [node.getAttribute('data-journal-scroll'), node.scrollTop]));
    positions.current.set(currentUrl.current, { top: scrollRef.current.scrollTop, focus, panes });
  }, []);
  const navigate = useCallback((patch, { replace = false, root = false } = {}) => {
    const previous = routeForAccount(uid);
    const route = { ...(root || (patch.view && patch.view !== previous.view) ? EMPTY : previous), ...patch };
    const url = routeUrl(route);
    if (url === currentUrl.current) return;
    if (!replace) {
      rememberScroll();
      pendingPosition.current = positions.current.get(url) ?? { top: 0 };
    }
    markCurrentEntry(uid);
    const entry = replace && previous !== EMPTY ? window.history.state : { journalFrom: currentUrl.current, journalOwner: uid };
    window.history[replace ? 'replaceState' : 'pushState'](entry, '', url);
    currentUrl.current = url;
    setState({ uid, route });
  }, [rememberScroll, uid]);
  const back = useCallback((fallback) => {
    const entry = window.history.state;
    if (entry?.journalFrom && entry.journalOwner === uid) window.history.back();
    else navigate(fallback, { replace: true });
  }, [navigate, uid]);
  useLayoutEffect(() => {
    const target = pendingPosition.current;
    if (target && scrollRef.current) {
      if (target.focus) Array.from(scrollRef.current.querySelectorAll('[data-journal-focus]'))
        .find((node) => node.getAttribute('data-journal-focus') === target.focus)?.focus({ preventScroll: true });
      scrollRef.current.querySelectorAll('[data-journal-scroll]').forEach((node) => {
        node.scrollTop = target.panes?.[node.getAttribute('data-journal-scroll')] ?? 0;
      });
      scrollRef.current.scrollTop = target.top;
    }
    pendingPosition.current = null;
  }, [state]);
  useLayoutEffect(() => {
    const previous = previousUid.current;
    previousUid.current = uid;
    const route = routeForAccount(uid);
    if ((previous && previous !== uid) || (uid && route === EMPTY)) {
      positions.current.clear();
      currentUrl.current = routeUrl(EMPTY);
      window.history.replaceState(uid ? { journalOwner: uid } : null, '', currentUrl.current);
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
    } else {
      markCurrentEntry(uid);
      currentUrl.current = routeUrl(route);
    }
  }, [uid]);
  useEffect(() => {
    const update = () => {
      rememberScroll();
      const route = routeForAccount(uid);
      currentUrl.current = routeUrl(route);
      if (route === EMPTY) window.history.replaceState(uid ? { journalOwner: uid } : null, '', currentUrl.current);
      else markCurrentEntry(uid);
      pendingPosition.current = positions.current.get(currentUrl.current) ?? { top: 0 };
      setState({ uid, route });
    };
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, [rememberScroll, uid]);
  return { route: state.uid === uid ? state.route : EMPTY, navigate, back, scrollRef };
}
