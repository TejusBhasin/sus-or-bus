import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Play } from 'lucide-react';
import RoundCard from '@/components/game/RoundCard';
import Leaderboard from '@/components/game/Leaderboard';
import { QUESTIONS, MAX_SCORE } from '@/components/game/gameData';

export default function CacGame() {
  const [phase, setPhase] = useState('intro');
  const [index, setIndex] = useState(0);
  const [verdict, setVerdict] = useState(null);
  const [reasonId, setReasonId] = useState(null);
  const [results, setResults] = useState([]);

  const question = QUESTIONS[index];
  const score = results.reduce((sum, r) => sum + (r.verdictOk ? 100 : 0) + (r.reasonOk ? 50 : 0), 0);
  const correctCount = results.reduce((sum, r) => sum + (r.verdictOk ? 1 : 0) + (r.reasonOk ? 1 : 0), 0);

  const answerReason = (id) => {
    setReasonId(id);
    setResults([...results, { verdictOk: verdict === question.verdict, reasonOk: id === question.correctReason }]);
  };

  const next = () => {
    setVerdict(null);
    setReasonId(null);
    if (index + 1 < QUESTIONS.length) setIndex(index + 1);
    else setPhase('result');
  };

  const restart = () => {
    setPhase('intro');
    setIndex(0);
    setVerdict(null);
    setReasonId(null);
    setResults([]);
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col pt-safe">
      <main className="w-full max-w-md mx-auto px-5 py-8 flex-1 flex flex-col">
        <div className="flex items-center justify-between mb-6">
          <Link to="/caclinks" className="inline-flex items-center gap-1.5 min-h-11 text-xs text-muted-foreground">
            <ArrowLeft className="w-4 h-4" />
            Links
          </Link>
          {phase === 'round' && (
            <span className="font-mono text-xs text-muted-foreground">
              {index + 1} of {QUESTIONS.length}
            </span>
          )}
        </div>

        {phase === 'intro' && (
          <div className="flex-1 flex flex-col">
            <h1 className="text-4xl font-black tracking-tighter leading-[0.95]">Can you tell?</h1>
            <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
              Three real sites. Each card shows what a scan of that site actually found. Call it sus or bus, then say why.
              No typing until the end.
            </p>
            <div className="mt-6 rounded-xl border border-border bg-card/60 p-4 text-xs leading-relaxed text-muted-foreground">
              <p className="font-semibold text-foreground mb-1">Scoring</p>
              A correct verdict is 100 points, the right reason another 50. Six picks, {MAX_SCORE} points.
            </div>
            <button
              onClick={() => setPhase('round')}
              className="mt-auto w-full min-h-14 rounded-xl bg-primary text-primary-foreground text-base font-bold inline-flex items-center justify-center gap-2"
            >
              <Play className="w-5 h-5" />
              Start
            </button>
          </div>
        )}

        {phase === 'round' && (
          <RoundCard
            question={question}
            step={verdict ? 'reason' : 'verdict'}
            verdict={verdict}
            reasonId={reasonId}
            isLast={index + 1 === QUESTIONS.length}
            onVerdict={setVerdict}
            onReason={answerReason}
            onNext={next}
          />
        )}

        {phase === 'result' && (
          <div className="flex-1 flex flex-col">
            <div className="text-center">
              <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Your score</p>
              <p className="mt-2 text-5xl font-black tracking-tighter">
                {score}
                <span className="text-lg text-muted-foreground font-mono"> / {MAX_SCORE}</span>
              </p>
              <p className="mt-2 text-sm text-muted-foreground">{correctCount} of 6 picks right</p>
            </div>
            <Leaderboard score={score} correct={correctCount} />
            <button
              onClick={restart}
              className="mt-6 w-full min-h-11 rounded-lg border border-border text-sm font-semibold hover:bg-secondary/60 transition-colors"
            >
              Play again
            </button>
          </div>
        )}
      </main>
    </div>
  );
}