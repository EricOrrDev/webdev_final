"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import QuestionBox from "./components/questionBox";
import StreetView from "./components/streetView";
import LocationSidebar from "./components/locationSidebar";
import AnswerOptions from "./types/answers";
import type { QuestionRecord } from "./types/question";
import { getDefaultActiveCategories } from "./config/features";
import { extractLocationLabel } from "./lib/locationLabel";

export default function Home() {
  const [questions, setQuestions] = useState<QuestionRecord[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [recordedAnswers, setRecordedAnswers] = useState<
    Array<{ question: string; answer: string; verified?: boolean }>
  >([]);
  const [isFinished, setIsFinished] = useState(false);

  const fetchQuestions = useCallback(async () => {
    const activeCats = getDefaultActiveCategories();
    const queryParam =
      activeCats.length > 0
        ? `?categories=${encodeURIComponent(activeCats.join(","))}`
        : "";

    const res = await fetch(`/api/questions${queryParam}`, { cache: "no-store" });
    return res.json();
  }, []);

  useEffect(() => {
    let active = true;
    fetchQuestions()
      .then((data) => {
        if (active && data.questions && Array.isArray(data.questions)) {
          setQuestions(data.questions);
        }
      })
      .catch((err) => {
        console.error("Failed to load questions from /api/questions:", err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchQuestions]);

  const handleLoadMore = async () => {
    try {
      setLoading(true);
      const data = await fetchQuestions();
      if (data.questions && Array.isArray(data.questions)) {
        setQuestions(data.questions);
        setCurrentIndex(0);
        setRecordedAnswers([]);
        setIsFinished(false);
      }
    } catch (err) {
      console.error("Failed to load questions from /api/questions:", err);
    } finally {
      setLoading(false);
    }
  };

  const currentQ = questions[currentIndex];

  const currentLocationLabel = useMemo(() => {
    if (!currentQ) return "";
    return extractLocationLabel(currentQ.question, currentQ.lat, currentQ.lng);
  }, [currentQ]);

  const currentAnswerOptions = useMemo(() => {
    if (!currentQ) return null;
    if (currentQ.question_type === "bool") {
      const opts =
        currentQ.options.length >= 2
          ? ([currentQ.options[0], currentQ.options[1]] as const)
          : (["Yes", "No"] as const);
      return AnswerOptions.bool(opts);
    }
    return AnswerOptions.multi(currentQ.options);
  }, [currentQ]);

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

  return (
    <main className="relative min-h-screen w-full bg-slate-950 flex flex-col justify-between p-6 select-none overflow-hidden">
      {/* 360 Google Street View Canvas (Full Screen Background) */}
      {currentQ && (
        <StreetView
          key={currentQ.id}
          lat={currentQ.lat}
          lng={currentQ.lng}
          heading={currentQ.heading}
          pitch={currentQ.pitch}
        />
      )}

      {/* Minimal Top Bar */}
      <header className="relative z-20 flex items-start justify-between gap-4 text-white pointer-events-none">
        <div className="mt-[76px] bg-slate-900/75 backdrop-blur-md px-4 py-2 rounded-2xl border border-white/10 shadow-lg pointer-events-auto">
          <p className="text-xs font-semibold text-white">
            Bend, OR
            {currentQ ? ` - ${currentIndex + 1} of ${questions.length}` : ""}
          </p>
          {currentQ && (
            <p className="text-[11px] text-slate-300 font-mono">
              {currentQ.lat.toFixed(4)}, {currentQ.lng.toFixed(4)}
            </p>
          )}
        </div>

        {/* Minimal Progress Dots */}
        {questions.length > 0 && (
          <div className="hidden sm:flex items-center gap-1.5 bg-slate-900/75 backdrop-blur-md px-3.5 py-2.5 rounded-2xl border border-white/10 shadow-lg pointer-events-auto">
            {questions.slice(0, 15).map((_, i) => (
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
            {questions.length > 15 && (
              <span className="text-[10px] text-slate-400 ml-1 font-mono">
                +{questions.length - 15}
              </span>
            )}
          </div>
        )}
      </header>

      {/* Collapsible Left Map Sidebar */}
      {currentQ && !isFinished && (
        <LocationSidebar
          lat={currentQ.lat}
          lng={currentQ.lng}
          locationLabel={currentLocationLabel}
        />
      )}

      {/* ALWAYS CENTERED IN THE MIDDLE BOTTOM */}
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 w-full max-w-lg px-4 flex flex-col items-center pointer-events-auto">
        {loading ? (
          <div className="rounded-2xl bg-slate-900/85 backdrop-blur-md p-5 text-center text-white shadow-xl border border-white/20">
            <p className="text-sm font-medium animate-pulse">
              Loading locations...
            </p>
          </div>
        ) : !isFinished && currentQ && currentAnswerOptions ? (
          <QuestionBox
            key={currentQ.id}
            question={currentQ.question}
            answerOptions={currentAnswerOptions}
            onSubmitAnswer={handleSubmitAnswer}
            defaultCollapsed={false}
          />
        ) : (
          <div className="w-full rounded-2xl bg-white/95 backdrop-blur-md border border-white/70 shadow-2xl p-6 text-slate-900 text-center">
            <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
              <CheckRoundedIcon />
            </div>
            <h2 className="text-lg font-bold">All Questions Completed</h2>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Answers have been submitted for community verification.
            </p>

            <div className="text-left bg-slate-50 rounded-xl p-3 mb-4 space-y-2 border border-slate-200/80 text-xs max-h-48 overflow-y-auto">
              {recordedAnswers.map((item, idx) => (
                <div
                  key={idx}
                  className="flex justify-between items-center gap-2 py-1 border-b border-slate-100 last:border-0"
                >
                  <span className="text-slate-600 truncate flex-1">
                    {item.question}
                  </span>
                  <span className="font-semibold text-emerald-700 flex-shrink-0">
                    {item.answer}
                  </span>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={handleLoadMore}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-all cursor-pointer shadow-md"
            >
              Load More Locations
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
