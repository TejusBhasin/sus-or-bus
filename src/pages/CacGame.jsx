import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Play, Timer } from 'lucide-react';
import RoundCard from '@/components/game/RoundCard';
import Leaderboard from '@/components/game/Leaderboard';
import PrizeScreen from '@/components/game/PrizeScreen';
import { MODES, MAX_SCORE } from '@/components/game/gameData';
import { invoke } from '@/lib/backend';
import { buildReasons, TAGLINE_TOTAL } from '@/components/game/taglines';

const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export default function CacGame() {
  // The booth runs the prize screen; the link from the site's footer does not.
  const [fromBooth] = useState(() => new URLSearchParams(window.location.search).get('booth') === '1');
  const [phase, setPhase] = useState('intro');
  const [modeId, setModeId] = useState('medium');
  const [index, setIndex] = useState(0);
  const [verdict, setVerdict] = useState(null);
  const [reasonId, setReasonId] = useState(null);
  const [results, setResults] = useState([]);
  const [seconds, setSeconds] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [playToken, setPlayToken] = useState('');

  const mode = MODES.find((m) => m.id === modeId) || MODES[1];
  const questions = mode.questions;
  const question = questions[index];

  // The reasons for each round are generated from that round's own evidence,
  // with two decoys the evidence rules out. Authored reasons stay as a fallback.
  const card = useMemo(() => {
    const generated = buildReasons(question);
    return generated ? { ...question, reasons: generated.reasons, correctReason: generated.correctReason } : question;
  }, [question]);

  // The clock runs only while a round is on screen.
  useEffect(() => {
    if (phase !== 'round') return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [phase]);

  const score = results.reduce((sum, r) => sum + (r.verdictOk ? 100 : 0) + (r.reasonOk ? 50 : 0), 0);
  const correctCount = results.reduce((sum, r) => sum + (r.verdictOk ? 1 : 0) + (r.reasonOk ? 1 : 0), 0);

  const start = () => {
    setIndex(0);
    setVerdict(null);
    setReasonId(null);
    setResults([]);
    setSeconds(0);
    setElapsed(0);
    setPlayToken('');
    setPhase('round');
    // The score needs a server-issued token, so it is asked for the moment the
    // round begins: the server measures the score against the time that really
    // passes between now and the submission.
    invoke('submitScore', { action: 'start', mode: mode.id })
      .then((res) => setPlayToken((res?.data || {}).playToken || ''))
      .catch(() => setPlayToken(''));
  };

  const answerReason = (id) => {
    setReasonId(id);
    setResults([...results, { verdictOk: verdict === card.verdict, reasonOk: id === card.correctReason }]);
  };

  const next = () => {
    setVerdict(null);
    setReasonId(null);
    if (index + 1 < questions.length) {
      setIndex(index + 1);
    } else {
      setElapsed(seconds);
      setPhase(fromBooth ? 'prize' : 'result');
    }
  };

  const changeMode = () => {
    setPhase('intro');
    setIndex(0);
    setVerdict(null);
    setReasonId(null);
    setResults([]);
    setSeconds(0);
    setElapsed(0);
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col pt-safe">
      <main className="w-full max-w-md mx-auto px-5 py-8 flex-1 flex flex-col">
        <div className="flex items-center justify-between mb-6">
          <Link
            to={fromBooth ? '/quicklinks' : '/'}
            className="inline-flex items-center gap-1.5 min-h-11 text-xs text-muted-foreground"
          >
            <ArrowLeft className="w-4 h-4" />
            {fromBooth ? 'Links' : 'Home'}
          </Link>
          {phase === 'round' && (
            <div className="flex items-center gap-3 font-mono text-xs text-muted-foreground">
              <span>
                {index + 1} of {questions.length}
              </span>
              <span className="inline-flex items-center gap-1">
                <Timer className="w-3.5 h-3.5" />
                {fmt(seconds)}
              </span>
            </div>
          )}
        </div>

        {phase === 'intro' && (
          <div className="flex-1 flex flex-col">
            <h1 className="text-4xl font-black tracking-tighter leading-[0.95]">Can you tell?</h1>
            <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
              Three real sites per round. Each card shows what a scan of that site actually found. Call it sus or bus,
              then say why. The clock runs while you think.
            </p>

            <p className="mt-6 text-xs uppercase tracking-[0.2em] text-muted-foreground">Pick a mode</p>
            <div className="mt-2 space-y-2">
              {MODES.map((m) => {
                const active = m.id === modeId;
                return (
                  <button
                    key={m.id}
                    onClick={() => setModeId(m.id)}
                    className={`w-full rounded-xl border px-4 py-3 text-left transition-colors ${
                      active ? 'border-primary bg-secondary/70' : 'border-border bg-card/60 hover:bg-secondary/40'
                    }`}
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span className="text-sm font-bold">{m.name}</span>
                      {fromBooth && (
                        <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                          Pile {m.pile}
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{m.blurb}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 rounded-xl border border-border bg-card/60 p-4 text-xs leading-relaxed text-muted-foreground">
              <p className="font-semibold text-foreground mb-1">Scoring</p>
              A correct verdict is 100 points, the right reason another 50. Six picks, {MAX_SCORE} points. The
              leaderboard ranks by points, then by the faster time.
              <p className="mt-2">
                Each round&apos;s reasons are built from that scan&apos;s own evidence:{' '}
                {TAGLINE_TOTAL.toLocaleString()} specific explanations, filtered down to the three you see.
              </p>
            </div>

            <div className="mt-auto pt-6">
              <button
                onClick={start}
                className="w-full min-h-14 rounded-xl bg-primary text-base font-bold text-primary-foreground inline-flex items-center justify-center gap-2"
              >
                <Play className="w-5 h-5" />
                Start on {mode.name.toLowerCase()}
              </button>
            </div>
          </div>
        )}

        {phase === 'round' && (
          <RoundCard
            question={card}
            step={verdict ? 'reason' : 'verdict'}
            verdict={verdict}
            reasonId={reasonId}
            isLast={index + 1 === questions.length}
            onVerdict={setVerdict}
            onReason={answerReason}
            onNext={next}
          />
        )}

        {phase === 'prize' && (
          <PrizeScreen mode={mode} score={score} time={elapsed} onContinue={() => setPhase('result')} />
        )}

        {phase === 'result' && (
          <div className="flex-1 flex flex-col">
            <div className="text-center">
              <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                {mode.name} mode · your score
              </p>
              <p className="mt-2 text-5xl font-black tracking-tighter">
                {score}
                <span className="text-lg text-muted-foreground font-mono"> / {MAX_SCORE}</span>
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                {correctCount} of 6 picks right · {fmt(elapsed)}
              </p>
            </div>

            <Leaderboard
              score={score}
              correct={correctCount}
              time={elapsed}
              mode={mode.id}
              playToken={playToken}
            />

            <div className="mt-6 flex gap-2">
              <button
                onClick={start}
                className="flex-1 min-h-11 rounded-lg bg-primary text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Play again
              </button>
              <button
                onClick={changeMode}
                className="flex-1 min-h-11 rounded-lg border border-border text-sm font-semibold transition-colors hover:bg-secondary/60"
              >
                Change mode
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}