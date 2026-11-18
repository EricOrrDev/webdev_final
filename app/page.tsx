"use client";

import { useState } from "react";
import QuestionBox from "./components/questionBox";
import AnswerOptions from "./types/answers";

// Sample OpenStreetMap QA questions queue
const SAMPLE_QUESTIONS = [
  {
    id: "sidewalk-surface",
    question: "Is this sidewalk concrete or asphalt?",
    options: AnswerOptions.multi([
      "Concrete",
      "Asphalt",
      "Brick / Pavers",
      "Gravel / Unpaved",
    ]),
  },
  {
    id: "aps-signal",
    question: "Is there an APS (Accessible Pedestrian Signal) at this crosswalk?",
    options: AnswerOptions.bool(["Yes", "No"]),
  },
  {
    id: "curb-ramp",
    question: "Is there a detectable tactile paving / bump tile on this curb ramp?",
    options: AnswerOptions.bool(["Yes", "No"]),
  },
  {
    id: "crosswalk-type",
    question: "What type of crosswalk markings are present?",
    options: AnswerOptions.multi([
      "Continental (zebra stripes)",
      "Standard (parallel lines)",
      "Ladder / Dashed",
      "No markings visible",
    ]),
  },
];

export default function Home() {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [recordedAnswers, setRecordedAnswers] = useState<
    Array<{ question: string; answer: string }>
  >([]);
  const [isFinished, setIsFinished] = useState(false);

  const currentQ = SAMPLE_QUESTIONS[currentIndex];

  const handleSubmitAnswer = (answer: string) => {
    const updated = [
      ...recordedAnswers,
      { question: currentQ.question, answer },
    ];
    setRecordedAnswers(updated);

    if (currentIndex + 1 < SAMPLE_QUESTIONS.length) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setIsFinished(true);
    }
  };

  const handleRestart = () => {
    setCurrentIndex(0);
    setRecordedAnswers([]);
    setIsFinished(false);
  };

  return (
    <main
      className="relative min-h-screen w-full bg-cover bg-center flex flex-col justify-between p-6 select-none overflow-hidden"
      style={{
        backgroundImage: `linear-gradient(to bottom, rgba(15, 23, 42, 0.45), rgba(15, 23, 42, 0.65)), url('https://images.unsplash.com/photo-1517649763962-0c623266ddc0?auto=format&fit=crop&w=1920&q=80')`,
      }}
    >
      {/* Top Bar / Navigation Mock */}
      <header className="flex flex-wrap items-center justify-between gap-4 text-white z-10">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-blue-400 bg-blue-950/70 px-2.5 py-1 rounded-full border border-blue-800">
            OpenStreetMap QA Viewer
          </span>
          <h1 className="text-2xl font-bold mt-1 drop-shadow-md">
            Street View Inspection
          </h1>
          <p className="text-xs text-slate-300 drop-shadow">
            Location: 4th Ave & Pine St, Seattle, WA (47.6101° N, 122.3370° W)
          </p>
        </div>

        {/* Progress Pills */}
        <div className="flex items-center gap-1.5 bg-slate-900/60 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10">
          {SAMPLE_QUESTIONS.map((_, i) => (
            <span
              key={i}
              className={`h-2 rounded-full transition-all duration-300 ${
                i === currentIndex && !isFinished
                  ? "w-6 bg-blue-400"
                  : i < currentIndex || isFinished
                  ? "w-2 bg-emerald-400"
                  : "w-2 bg-white/30"
              }`}
            />
          ))}
        </div>
      </header>

      {/* Simulated Street View Center Canvas Indicator */}
      <div className="flex-1 flex items-center justify-center pointer-events-none">
        <div className="bg-black/40 text-slate-200 px-4 py-2 rounded-full text-xs uppercase tracking-widest backdrop-blur-md border border-white/10 shadow-lg">
          Google Street View Simulation
        </div>
      </div>

      {/* ALWAYS CENTERED IN THE MIDDLE BOTTOM */}
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 w-full max-w-lg px-4 flex flex-col items-center pointer-events-auto">
        {!isFinished ? (
          <QuestionBox
            key={currentQ.id}
            question={currentQ.question}
            answerOptions={currentQ.options}
            questionNumber={currentIndex + 1}
            totalQuestions={SAMPLE_QUESTIONS.length}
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
              Thank you for contributing to OpenStreetMap data validation.
            </p>

            <div className="text-left bg-slate-50 rounded-xl p-3 mb-4 space-y-2 border border-slate-200/80 text-xs">
              {recordedAnswers.map((item, idx) => (
                <div key={idx} className="flex justify-between gap-2">
                  <span className="text-slate-600 truncate flex-1">{item.question}</span>
                  <span className="font-semibold text-emerald-700 flex-shrink-0">
                    {item.answer}
                  </span>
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
