"use client";

import { useEffect, useState, useMemo } from "react";
import QuestionBox from "./components/questionBox";
import StreetView from "./components/streetView";
import AnswerOptions from "./types/answers";
import type { QuestionRecord } from "./types/question";

export default function Home() {
  const [questions, setQuestions] = useState<QuestionRecord[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [recordedAnswers, setRecordedAnswers] = useState<
    Array<{ question: string; answer: string; verified?: boolean }>
  >([]);
  const [isFinished, setIsFinished] = useState(false);

  // Fetch questions from API route
  useEffect(() => {
    async function loadQuestions() {
      try {
        setLoading(true);
        const res = await fetch("/api/questions");
        const data = await res.json();
        if (data.questions && Array.isArray(data.questions)) {
          setQuestions(data.questions);
        }
      } catch (err) {
        console.error("Failed to load questions from /api/questions:", err);
      } finally {
        setLoading(false);
      }
    }
    loadQuestions();
  }, []);

  const currentQ = questions[currentIndex];

  // Convert current question record to AnswerOptions type
  const currentAnswerOptions = useMemo(() => {
    if (!currentQ) return null;
    if (currentQ.question_type === "bool") {
      const opts = currentQ.options.length >= 2
        ? ([currentQ.options[0], currentQ.options[1]] as const)
        : (["Yes", "No"] as const);
      return AnswerOptions.bool(opts);
    }
    return AnswerOptions.multi(currentQ.options);
  }, [currentQ]);

  // Handle submitting an answer to /api/answers
  const handleSubmitAnswer = async (answer: string) => {
    if (!currentQ || submitting) return;

    try {
      setSubmitting(true);
      const res = await fetch("/api/answers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId: currentQ.id,
          answer,
        }),
      });

      const result = await res.json();
      const verified = result?.verification?.verified ?? false;

      setRecordedAnswers((prev) => [
        ...prev,
        { question: currentQ.question, answer, verified },
      ]);

      if (currentIndex + 1 < questions.length) {
        setCurrentIndex((prev) => prev + 1);
      } else {
        setIsFinished(true);
      }
    } catch (err) {
      console.error("Failed to submit answer to /api/answers:", err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRestart = () => {
    setCurrentIndex(0);
    setRecordedAnswers([]);
    setIsFinished(false);
  };

  return (
    <main className="relative min-h-screen w-full bg-slate-950 flex flex-col justify-between p-6 select-none overflow-hidden">
      {/* 360° Google Street View Canvas (Full Screen Background) */}
      {currentQ && (
        <StreetView
          key={currentQ.id}
          lat={currentQ.lat}
          lng={currentQ.lng}
          heading={currentQ.heading}
          pitch={currentQ.pitch}
        />
      )}

      {/* Top Bar / Navigation Overlay */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-4 text-white pointer-events-auto">
        <div className="bg-slate-900/80 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-white/10 shadow-lg">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-400 bg-blue-950/80 px-2 py-0.5 rounded-full border border-blue-800">
              OpenStreetMap QA
            </span>
            <span className="text-xs text-slate-400">
              {currentQ ? `Question ${currentIndex + 1} of ${questions.length}` : "Loading..."}
            </span>
          </div>
          <p className="text-xs text-slate-300 mt-1 font-mono">
            {currentQ ? (
              <>
                📍 {currentQ.lat.toFixed(4)}°, {currentQ.lng.toFixed(4)}°
                {currentQ.osm_id && ` (${currentQ.osm_id})`}
              </>
            ) : (
              "Loading coordinates..."
            )}
          </p>
        </div>

        {/* Progress Pills */}
        {questions.length > 0 && (
          <div className="flex items-center gap-1.5 bg-slate-900/80 backdrop-blur-md px-3.5 py-2.5 rounded-2xl border border-white/10 shadow-lg">
            {questions.map((_, i) => (
              <span
                key={i}
                className={`h-2 rounded-full transition-all duration-300 ${
                  i === currentIndex && !isFinished
                    ? "w-6 bg-blue-400"
                    : i < currentIndex || isFinished
                    ? "w-2 bg-emerald-400"
                    : "w-2 bg-white/20"
                }`}
              />
            ))}
          </div>
        )}
      </header>

      {/* ALWAYS CENTERED IN THE MIDDLE BOTTOM */}
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 w-full max-w-lg px-4 flex flex-col items-center pointer-events-auto">
        {loading ? (
          <div className="rounded-2xl bg-slate-900/85 backdrop-blur-md p-5 text-center text-white shadow-xl border border-white/20">
            <p className="text-sm font-medium animate-pulse">Loading location from OpenStreetMap...</p>
          </div>
        ) : !isFinished && currentQ && currentAnswerOptions ? (
          <QuestionBox
            key={currentQ.id}
            question={currentQ.question}
            answerOptions={currentAnswerOptions}
            questionNumber={currentIndex + 1}
            totalQuestions={questions.length}
            onSubmitAnswer={handleSubmitAnswer}
            defaultCollapsed={false}
          />
        ) : (
          /* Completion Summary Card */
          <div className="w-full rounded-2xl bg-white/95 backdrop-blur-md border border-white/70 shadow-2xl p-6 text-slate-900 text-center animate-in fade-in zoom-in-95 duration-300">
            <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center text-2xl font-bold">
              ✓
            </div>
            <h2 className="text-lg font-bold">All Questions Completed!</h2>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Answers have been submitted to the database for cross-verification.
            </p>

            <div className="text-left bg-slate-50 rounded-xl p-3 mb-4 space-y-2 border border-slate-200/80 text-xs">
              {recordedAnswers.map((item, idx) => (
                <div key={idx} className="flex justify-between items-center gap-2">
                  <span className="text-slate-600 truncate flex-1">{item.question}</span>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <span className="font-semibold text-emerald-700">{item.answer}</span>
                    {item.verified && (
                      <span className="bg-emerald-100 text-emerald-800 text-[10px] px-1.5 py-0.5 rounded font-bold">
                        Verified
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={handleRestart}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-all cursor-pointer shadow-md"
            >
              Inspect Another Location
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
