import TripCover from '../../components/ui/TripCover.jsx';
import { useEffect, useRef, useState } from 'react';

const STEPS = [
  {
    title: '歡迎使用智の旅行',
    description: '行程、地圖、票券、記帳、清單與旅伴協作集中在同一旅程。',
  },
  {
    title: '用適合裝置的方式規劃',
    description: '手機使用單日時間軸；桌面使用多日並排畫面。',
  },
  {
    title: '從地圖掌握移動順序',
    description: '地圖依當日順序顯示景點，標記、卡片與日期同步。',
  },
  {
    title: '集中管理票券與旅費',
    description: '保存票券與附件、記錄共同支出，並標記轉帳完成狀態。',
  },
  {
    title: '先試範例，或建立自己的旅程',
    description: '範例可編輯且只保存在本機；正式旅程可分享即時協作。',
  },
];

const getInitialStep = (value) => (
  Number.isInteger(value) && value >= 0 && value < STEPS.length ? value : 0
);

export default function FirstRunWelcomeDialog({
  t,
  initialStep = 0,
  mode = 'first-run',
  onOpenDemo,
  onCreateTrip,
  onSkip,
  onClose,
}) {
  const isReplay = mode === 'replay';
  const [step, setStep] = useState(() => getInitialStep(initialStep));
  const dialogRef = useRef(null);
  const completedRef = useRef(false);
  const closeCallback = isReplay ? (onClose || onSkip) : onSkip;
  const callbacksRef = useRef({ onOpenDemo, onCreateTrip, onClose: closeCallback });

  useEffect(() => {
    callbacksRef.current = { onOpenDemo, onCreateTrip, onClose: closeCallback };
  }, [closeCallback, onCreateTrip, onOpenDemo]);

  const finishOnce = (callback) => {
    if (completedRef.current) return;
    completedRef.current = true;
    callback?.();
  };

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusable = dialogRef.current?.querySelector(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    focusable?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        finishOnce(callbacksRef.current.onClose);
        return;
      }
      if (event.key !== 'Tab') return;

      const focusableItems = Array.from(dialogRef.current?.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ) || []);
      if (!focusableItems.length) return;
      const first = focusableItems[0];
      const last = focusableItems[focusableItems.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const current = STEPS[step];
  const finalStep = step === STEPS.length - 1;
  const translate = typeof t === 'function' ? t : (value) => value;
  const testIdPrefix = isReplay ? 'feature-introduction' : 'first-run';
  const titleId = `${testIdPrefix}-title`;
  const descriptionId = `${testIdPrefix}-description`;

  return (
    <div
      className="fixed inset-0 z-[10070] flex items-center justify-center overflow-x-hidden bg-slate-950/60 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-6"
      style={{
        paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
      }}
      data-testid={isReplay ? 'feature-introduction-dialog' : 'first-run-welcome-dialog'}
      data-mode={isReplay ? 'replay' : 'first-run'}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
    >
      <section
        ref={dialogRef}
        className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-xl min-w-0 flex-col overflow-hidden travel-panel rounded-3xl border border-[var(--travel-border)] shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden px-5 py-6 sm:px-8 sm:py-8">
          <div className="mb-4" data-testid={`${testIdPrefix}-progress`}>
            <p className="mb-2 text-sm font-semibold text-blue-700 dark:text-blue-300">
              第 {step + 1} / {STEPS.length} 步
            </p>
            <div
              className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
              role="progressbar"
              aria-label={`第 ${step + 1} / ${STEPS.length} 步`}
              aria-valuemin={1}
              aria-valuemax={STEPS.length}
              aria-valuenow={step + 1}
            >
              <div
                className="h-full rounded-full bg-blue-600 transition-[width]"
                style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
              />
            </div>
          </div>

          <TripCover className="trip-cover--panorama mb-5" />
          <div className="min-w-0 break-words" data-testid={`${testIdPrefix}-step`}>
            <p className="mb-3 text-sm font-bold uppercase tracking-wide text-blue-700 dark:text-blue-300">
              {translate('首次使用介紹')}
            </p>
            <h2 id={titleId} className="break-words text-2xl font-black sm:text-3xl">
              {translate(current.title)}
            </h2>
            <p id={descriptionId} className="mt-4 break-words text-base leading-7 text-slate-600 dark:text-slate-300">
              {translate(current.description)}
            </p>
          </div>
        </div>

        <footer
          className="grid shrink-0 grid-cols-1 gap-2 border-t border-slate-200 bg-slate-50 px-5 py-4 sm:grid-cols-2 sm:px-8 dark:border-slate-700 dark:bg-slate-950/40"
          style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
        >
          {step > 0 ? (
            <button
              type="button"
              data-testid={`${testIdPrefix}-back`}
              onClick={() => setStep((value) => Math.max(0, value - 1))}
              className="min-h-11 rounded-xl border border-slate-300 px-4 py-2 font-bold dark:border-slate-600"
            >
              {translate('返回')}
            </button>
          ) : null}

          {!finalStep ? (
            <button
              type="button"
              data-testid={`${testIdPrefix}-next`}
              onClick={() => setStep((value) => Math.min(STEPS.length - 1, value + 1))}
              className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 font-bold text-white hover:bg-blue-700"
            >
              {translate('下一步')}
            </button>
          ) : (
            <>
              <button
                type="button"
                data-testid={`${testIdPrefix}-open-demo`}
                onClick={() => finishOnce(onOpenDemo)}
                className="min-h-11 rounded-xl bg-blue-600 px-4 py-2 font-bold text-white hover:bg-blue-700"
              >
                {translate('東京三日自由行（範例）')}
              </button>
              <button
                type="button"
                data-testid={`${testIdPrefix}-create-trip`}
                onClick={() => finishOnce(onCreateTrip)}
                className="min-h-11 rounded-xl border border-blue-300 px-4 py-2 font-bold text-blue-800 dark:border-blue-700 dark:text-blue-200"
              >
                {translate('建立我的第一個旅程')}
              </button>
            </>
          )}

          <button
            type="button"
            data-testid={isReplay ? 'feature-introduction-close' : 'first-run-skip'}
            aria-label={isReplay ? '關閉認識 Travel' : undefined}
            onClick={() => finishOnce(closeCallback)}
            className="min-h-11 rounded-xl px-4 py-2 font-bold text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {translate('略過介紹')}
          </button>
        </footer>
      </section>
    </div>
  );
}
