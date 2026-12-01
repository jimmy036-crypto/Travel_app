import React from 'react';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import { useJournalRoute } from './useJournalRoute.js';
beforeEach(() => window.history.replaceState(null, '', '/'));
it('keeps view, city, search and return navigation in the URL', () => {
  const { result } = renderHook(() => useJournalRoute('alice'));
  act(() => result.current.navigate({ view: 'footprints', city: 'kyoto', query: '光' }));
  expect(new URLSearchParams(window.location.search).get('view')).toBe('footprints');
  expect(result.current.route.city).toBe('kyoto');
  const { result: reopened } = renderHook(() => useJournalRoute('alice'));
  expect(reopened.current.route.query).toBe('光');
  act(() => { window.history.replaceState(null, '', '/?view=memories&memory=trip'); window.dispatchEvent(new PopStateEvent('popstate')); });
  expect(result.current.route.memory).toBe('trip');
});
it('clears private selection on account switch', () => {
  window.history.replaceState(null, '', '/?view=memories&memory=alice-trip&q=private');
  const { result, rerender } = renderHook(({ uid }) => useJournalRoute(uid), { initialProps: { uid: 'alice' } });
  rerender({ uid: 'bob' });
  expect(result.current.route.memory).toBe('');
  expect(result.current.route.query).toBe('');
});

it('keeps an initial search private when another account goes Back', async () => {
  window.history.replaceState({ unrelated: 'preserve' }, '', '/?view=memories');
  const { result, rerender } = renderHook(({ uid }) => useJournalRoute(uid), { initialProps: { uid: '' } });
  rerender({ uid: 'alice' });
  act(() => result.current.navigate({ query: 'private-search' }, { replace: true }));
  expect(window.history.state.unrelated).toBe('preserve');
  act(() => result.current.navigate({ memory: 'alice-trip' }));
  rerender({ uid: 'bob' });
  await act(async () => {
    const popped = new Promise((done) => window.addEventListener('popstate', done, { once: true }));
    window.history.back();
    await popped;
  });
  expect(result.current.route.view).toBe('trips');
  expect(result.current.route.query).toBe('');
  expect(window.location.search).toBe('');
});

it.each(['alice', 'bob'])('checks the owner of a reloaded journal URL when %s signs in', (uid) => {
  window.history.replaceState({ journalOwner: 'alice' }, '', '/?view=memories&q=private-search');
  const { result, rerender } = renderHook(({ account }) => useJournalRoute(account), { initialProps: { account: '' } });
  expect(result.current.route.query).toBe('');
  rerender({ account: uid });
  const expected = uid === 'alice' ? 'private-search' : '';
  expect(result.current.route.query).toBe(expected);
  expect(new URLSearchParams(window.location.search).get('q') || '').toBe(expected);
});

it('restores the exact remounted story button and reading position on Back', async () => {
  window.history.replaceState(null, '', '/?view=memories');
  function Reader() {
    const { route, navigate, back, scrollRef } = useJournalRoute('alice');
    return <main ref={scrollRef}>{route.memory
      ? <section><h2>回憶正文</h2><button onClick={() => back({ memory: '' })}>返回</button></section>
      : <ul>{['北行', '海線'].map((id) => <li key={id}><button data-journal-focus={`memory:${id}`}
          onClick={() => navigate({ memory: id })}>{id}</button></li>)}</ul>}
    </main>;
  }
  render(<Reader />);
  const main = screen.getByRole('main');
  const trigger = screen.getByRole('button', { name: '海線' });
  main.scrollTop = 185;
  trigger.focus();
  fireEvent.click(trigger);
  expect(trigger).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: '回憶正文' })).toBeVisible();
  const back = screen.getByRole('button', { name: '返回' });
  back.focus();
  fireEvent.click(back);
  await waitFor(() => expect(screen.getByRole('button', { name: '海線' })).toHaveFocus());
  expect(screen.getByRole('button', { name: '海線' })).not.toBe(trigger);
  expect(main.scrollTop).toBe(185);
});
