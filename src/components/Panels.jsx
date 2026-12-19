import React, { useEffect, useRef, useState } from 'react';
import { Send, Sparkles, Volume2, VolumeX, MicOff, Hand, Star, Crown, Loader2, Check, X, BarChart3 } from 'lucide-react';
import { initials, avatarColor, fmtTime } from '../lib/format';

/* ------------------------------- chat ------------------------------- */
export function ChatPanel({ messages, onSend, disabled }) {
  const [text, setText] = useState('');
  const boxRef = useRef(null);

  useEffect(() => {
    const el = boxRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  function submit(e) {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    onSend(t);
    setText('');
  }

  return (
    <div className="flex h-full flex-col">
      <div ref={boxRef} className="scroll-thin flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 && (
          <p className="mt-6 text-center text-[13px] text-chalk/40">مفيش رسائل لسه. ابدأ الكلام 👋</p>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`flex gap-2 ${m.mine ? 'flex-row-reverse' : ''}`}>
            <div
              className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
              style={{ background: avatarColor(m.name) }}
            >
              {initials(m.name)}
            </div>
            <div className={`max-w-[78%] ${m.mine ? 'items-end text-right' : ''}`}>
              <div className="mb-1 flex items-center gap-1.5 text-[10.5px] font-bold text-chalk/40">
                <span>{m.mine ? 'أنا' : m.name}</span>
                <span className="tnum">{fmtTime(m.ts)}</span>
              </div>
              <div
                className={`rounded-2xl px-3.5 py-2 text-[13.5px] leading-relaxed ${
                  m.mine ? 'bg-clay text-white' : 'bg-white/[0.07] text-chalk/90'
                }`}
              >
                {m.text}
              </div>
            </div>
          </div>
        ))}
      </div>
      <form onSubmit={submit} className="flex items-center gap-2 border-t border-white/10 p-3">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="اكتب رسالة…"
          maxLength={500}
          disabled={disabled}
          className="w-full rounded-xl border border-white/10 bg-white/[0.06] px-3.5 py-2.5 text-[13.5px] text-chalk placeholder:text-chalk/30 outline-none focus:border-sage/50"
        />
        <button className="room-btn shrink-0 !px-3" disabled={disabled || !text.trim()} aria-label="إرسال">
          <Send size={16} />
        </button>
      </form>
    </div>
  );
}

/* ------------------------------- people ------------------------------- */
export function PeoplePanel({ participants, isHost, hands, onMute, onVolume, onSpotlight, onAskUnmute }) {
  const raised = participants.filter((p) => hands[p.identity]);
  return (
    <div className="scroll-thin h-full overflow-y-auto px-3 py-3">
      {isHost && (
        <div className="mb-3 rounded-xl border border-white/10 bg-white/[0.04] p-3">
          <div className="flex items-center gap-2 text-[12px] font-extrabold text-chalk/60">
            <Hand size={13} className={raised.length ? 'text-clay' : ''} />
            طابور رفع اليد
          </div>
          {raised.length === 0 ? (
            <p className="mt-1.5 text-[12px] text-chalk/35">محدش رافع يده دلوقتي</p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {raised.map((p, i) => (
                <span key={p.identity} className="rounded-lg bg-clay/20 px-2 py-1 text-[11.5px] font-bold text-clay-100">
                  {i + 1}. {p.name}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="space-y-1.5">
        {participants.map((p) => (
          <div key={p.identity} className="rounded-xl px-2 py-2 hover:bg-white/[0.05]">
            <div className="flex items-center gap-2.5">
              <div
                className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
                style={{ background: avatarColor(p.name) }}
              >
                {initials(p.name)}
                {hands[p.identity] && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-clay text-[9px]">
                    ✋
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 truncate text-[13px] font-bold text-chalk/90">
                  <span className="truncate">{p.name}</span>
                  {p.isLocal && <span className="text-[10px] font-normal text-chalk/35">(أنا)</span>}
                  {p.host && <Crown size={11} className="shrink-0 text-clay-200" />}
                </div>
                <div className="flex items-center gap-2 text-[10.5px] text-chalk/40">
                  <span className={p.micOn ? 'text-sage-200' : ''}>{p.micOn ? 'مايك شغال' : 'مايك مقفول'}</span>
                  {p.screenOn && <span>· بيشارك الشاشة</span>}
                </div>
              </div>
              {isHost && !p.isLocal && (
                <div className="flex items-center gap-1">
                  <button
                    className="room-btn !rounded-lg !p-1.5"
                    title="اكتم"
                    onClick={() => onMute(p.identity)}
                  >
                    <MicOff size={13} />
                  </button>
                  <button
                    className="room-btn !rounded-lg !p-1.5"
                    title="اطلب منه يفتح المايك"
                    onClick={() => onAskUnmute(p.identity)}
                  >
                    <Volume2 size={13} />
                  </button>
                </div>
              )}
            </div>
            {isHost && !p.isLocal && (
              <div className="mt-1.5 flex items-center gap-2 pl-1">
                {p.volume === 0 ? <VolumeX size={12} className="text-chalk/30" /> : <Volume2 size={12} className="text-chalk/30" />}
                <input
                  type="range"
                  className="vol w-full"
                  min="0"
                  max="1"
                  step="0.05"
                  value={p.volume}
                  onChange={(e) => onVolume(p.identity, Number(e.target.value))}
                />
                <span className="tnum w-8 text-[10px] text-chalk/35">{Math.round(p.volume * 100)}</span>
              </div>
            )}
          </div>
        ))}
      </div>

      {isHost && (
        <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11.5px] leading-relaxed text-chalk/40">
          قائمة الحضور دي بتظهرلك انت بس. الطلبة مبيشوفوش قائمة المسجّلين ولا حضور بعض.
        </div>
      )}
    </div>
  );
}

/* ------------------------------- polls ------------------------------- */
export function PollsPanel({ isHost, polls, onCreate, onVote, onEnd, myId }) {
  const [q, setQ] = useState('');
  const [opts, setOpts] = useState(['', '']);
  const list = Object.values(polls).sort((a, b) => b.createdAt - a.createdAt);

  function create(e) {
    e.preventDefault();
    const clean = opts.map((o) => o.trim()).filter(Boolean);
    if (!q.trim() || clean.length < 2) return;
    onCreate(q.trim(), clean);
    setQ('');
    setOpts(['', '']);
  }

  return (
    <div className="scroll-thin h-full overflow-y-auto px-3 py-3">
      {isHost && (
        <form onSubmit={create} className="mb-4 rounded-xl border border-white/10 bg-white/[0.04] p-3">
          <div className="mb-2 flex items-center gap-2 text-[12px] font-extrabold text-chalk/60">
            <BarChart3 size={13} /> استفتاء سريع
          </div>
          <input
            className="mb-2 w-full rounded-lg border border-white/10 bg-white/[0.06] px-3 py-2 text-[13px] text-chalk placeholder:text-chalk/30 outline-none"
            placeholder="السؤال… (فهمتوا الشرح ده؟)"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            maxLength={140}
          />
          {opts.map((o, i) => (
            <input
              key={i}
              className="mb-1.5 w-full rounded-lg border border-white/10 bg-white/[0.06] px-3 py-2 text-[12.5px] text-chalk placeholder:text-chalk/30 outline-none"
              placeholder={`اختيار ${i + 1}`}
              value={o}
              maxLength={60}
              onChange={(e) => setOpts(opts.map((v, j) => (j === i ? e.target.value : v)))}
            />
          ))}
          <div className="mt-1 flex items-center justify-between">
            <button
              type="button"
              className="text-[11.5px] font-bold text-chalk/40 hover:text-chalk/70"
              onClick={() => setOpts([...opts, ''])}
              disabled={opts.length >= 5}
            >
              + اختيار
            </button>
            <button className="room-btn !py-1.5 text-[12px]">ابعت الاستفتاء</button>
          </div>
        </form>
      )}

      {list.length === 0 && <p className="mt-6 text-center text-[13px] text-chalk/40">مفيش استفتاءات لسه</p>}

      {list.map((p) => {
        const total = Object.keys(p.votes || {}).length;
        const mine = p.votes?.[myId];
        return (
          <div key={p.id} className="mb-3 rounded-xl border border-white/10 bg-white/[0.04] p-3">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[13.5px] font-bold text-chalk/90">{p.q}</p>
              {p.ended && <span className="chip !border-white/10 !bg-white/5 !text-chalk/40">مقفول</span>}
            </div>
            <div className="mt-2.5 space-y-1.5">
              {p.options.map((o, i) => {
                const votes = Object.values(p.votes || {}).filter((v) => v === i).length;
                const pct = total ? Math.round((votes / total) * 100) : 0;
                return (
                  <button
                    key={i}
                    onClick={() => !p.ended && onVote(p.id, i)}
                    disabled={p.ended}
                    className={`relative w-full overflow-hidden rounded-lg border px-3 py-2 text-right text-[12.5px] transition ${
                      mine === i ? 'border-sage/60 text-white' : 'border-white/10 text-chalk/75 hover:border-white/25'
                    }`}
                  >
                    <span
                      className="absolute inset-y-0 right-0 bg-sage/20 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                    <span className="relative flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        {mine === i && <Check size={12} className="text-sage-200" />}
                        {o}
                      </span>
                      <span className="tnum text-[11px] text-chalk/45">{votes} · {pct}%</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-chalk/35">
              <span className="tnum">{total} صوت</span>
              {isHost && !p.ended && (
                <button className="font-bold text-chalk/50 hover:text-chalk/80" onClick={() => onEnd(p.id)}>
                  اقفل الاستفتاء
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------- AI ------------------------------- */
const SUGGESTIONS = [
  'اشرح الفكرة دي ببساطة أكتر',
  'اعملي مثال من الحياة اليومية',
  'جهّزي ٣ أسئلة أختبر بيهم الفهم',
  'اكتبي ملخص سريع للسبورة',
];

export function AiPanel({ messages, onAsk, onSummarize, busy, summary, onSaveSummary, saved, onSendToClass }) {
  const [text, setText] = useState('');
  const boxRef = useRef(null);

  useEffect(() => {
    const el = boxRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, busy]);

  function submit(e) {
    e.preventDefault();
    const t = text.trim();
    if (!t || busy) return;
    onAsk(t);
    setText('');
  }

  return (
    <div className="flex h-full flex-col">
      <div ref={boxRef} className="scroll-thin flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 && (
          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5">
            <div className="flex items-center gap-2 text-[12.5px] font-extrabold text-chalk/70">
              <Sparkles size={14} className="text-clay-200" /> مساعد 7SA
            </div>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-chalk/45">
              اسألني أي حاجة وانت بتشرح: مثال أسهل، سؤال للطلبة، شرح بطريقة تانية، أو ملخص للحصة.
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => onAsk(s)}
                  className="rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1.5 text-[11.5px] font-bold text-chalk/60 hover:bg-white/[0.1]"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i}>
            <div
              className={`whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                m.role === 'user' ? 'bg-clay/20 text-chalk/90' : 'bg-white/[0.06] text-chalk/85'
              }`}
            >
              {m.content}
            </div>
            {onSendToClass && m.role !== 'user' && (
              <button
                onClick={() => onSendToClass(m.content)}
                className="mt-1 inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.05] px-2 py-1 text-[11px] font-bold text-chalk/55 hover:bg-white/[0.1]"
              >
                <Send size={11} /> ابعتها للفصل
              </button>
            )}
          </div>
        ))}

        {busy && (
          <div className="flex items-center gap-2 text-[12.5px] text-chalk/40">
            <Loader2 size={14} className="animate-spin" /> بفكّر…
          </div>
        )}

        {summary && (
          <div className="rounded-xl border border-sage/30 bg-sage/[0.08] p-3.5">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[12px] font-extrabold text-sage-200">ملخص الحصة</span>
              <button
                onClick={onSaveSummary}
                disabled={saved}
                className="text-[11.5px] font-bold text-chalk/50 hover:text-chalk/80 disabled:text-sage-200"
              >
                {saved ? 'اتحفظ ✓' : 'احفظه'}
              </button>
            </div>
            <div className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-chalk/75">{summary}</div>
          </div>
        )}
      </div>

      <div className="border-t border-white/10 p-3">
        <button
          onClick={onSummarize}
          disabled={busy}
          className="room-btn mb-2 w-full !py-2 text-[12.5px]"
        >
          <Star size={13} /> لخّص الحصة + أسئلة مراجعة
        </button>
        <form onSubmit={submit} className="flex items-center gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="اسأل المساعد…"
            maxLength={500}
            className="w-full rounded-xl border border-white/10 bg-white/[0.06] px-3.5 py-2.5 text-[13.5px] text-chalk placeholder:text-chalk/30 outline-none focus:border-sage/50"
          />
          <button className="room-btn shrink-0 !px-3" disabled={busy || !text.trim()} aria-label="إرسال">
            <Send size={16} />
          </button>
        </form>
      </div>
    </div>
  );
}
