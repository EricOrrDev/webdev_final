"use client";

import { useState, useRef, useEffect } from "react";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import type AnswerOptions from "../types/answers";

type QuestionBoxProps = {
  question: string;
  answerOptions: AnswerOptions;
  onSubmitAnswer?: (answer: string) => void;
  defaultCollapsed?: boolean;
};

export default function QuestionBox({
  question,
  answerOptions,
  onSubmitAnswer,
  defaultCollapsed = false,
}: QuestionBoxProps) {
  const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed);
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [isCustomMode, setIsCustomMode] = useState(false);
  const [customAnswer, setCustomAnswer] = useState("");
  const customInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isCustomMode) {
      customInputRef.current?.focus();
    }
  }, [isCustomMode]);

  const effectiveAnswer = isCustomMode
    ? customAnswer.trim() || null
    : selectedAnswer;

  const handleSelectPreset = (option: string) => {
    setIsCustomMode(false);
    setSelectedAnswer(option);
  };

  const handleToggleCustom = () => {
    setIsCustomMode((prev) => {
      const next = !prev;
      if (next) {
        setSelectedAnswer(null);
      }
      return next;
    });
  };

  const handleSubmit = () => {
    if (effectiveAnswer && onSubmitAnswer) {
      onSubmitAnswer(effectiveAnswer);
    }
  };

  return (
    <div
      className={`w-full max-w-lg rounded-2xl border shadow-xl backdrop-blur-md overflow-hidden transition-[opacity,background-color,border-color,box-shadow] duration-380 ease-[cubic-bezier(0.32,0.72,0,1)] ${
        isCollapsed
          ? "bg-white/40 border-white/30 text-slate-800 opacity-45 hover:opacity-100 hover:bg-white/85 shadow-md hover:shadow-2xl"
          : "bg-white/95 border-white/70 text-slate-900 opacity-100 shadow-2xl"
      }`}
    >
      {/* Header bar: Question + Collapse/Expand button */}
      <button
        type="button"
        onClick={() => setIsCollapsed((prev) => !prev)}
        className="w-full flex items-center justify-between p-4 text-left gap-3 cursor-pointer select-none hover:bg-black/5 transition-colors duration-200"
        aria-expanded={!isCollapsed}
        title={isCollapsed ? "Click to expand" : "Click to collapse"}
      >
        <span className="text-base font-semibold leading-snug tracking-tight flex-1 pr-1">
          {question}
        </span>

        <span
          className={`flex items-center justify-center w-7 h-7 rounded-full bg-slate-200/60 text-slate-600 transition-transform duration-380 ease-[cubic-bezier(0.32,0.72,0,1)] flex-shrink-0 ${
            isCollapsed ? "rotate-0" : "rotate-180"
          }`}
          aria-hidden="true"
        >
          <KeyboardArrowDownRoundedIcon fontSize="small" />
        </span>
      </button>

      {/* Collapsible Content using CSS Grid with Apple-standard easing curve */}
      <div
        className={`grid transition-[grid-template-rows,opacity] duration-380 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          isCollapsed
            ? "grid-rows-[0fr] opacity-0"
            : "grid-rows-[1fr] opacity-100"
        }`}
      >
        <div className="overflow-hidden">
          <div className="px-4 pb-4 pt-1 border-t border-slate-200/60">
            <div className="flex items-center justify-between mb-2 mt-1">
              <p className="text-xs uppercase tracking-wider text-slate-500 font-semibold">
                Select an option
              </p>
              <button
                type="button"
                onClick={handleToggleCustom}
                className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-lg transition-colors cursor-pointer ${
                  isCustomMode
                    ? "bg-blue-100 text-blue-700"
                    : "text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                }`}
              >
                <EditRoundedIcon sx={{ fontSize: 13 }} />
                <span>{isCustomMode ? "Cancel custom" : "Custom"}</span>
              </button>
            </div>

            {/* Answer Options Grid */}
            <div
              className={`grid gap-2 ${
                answerOptions.type === "bool" ? "grid-cols-2" : "grid-cols-1"
              }`}
            >
              {answerOptions.options.map((option) => {
                const isSelected = !isCustomMode && selectedAnswer === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => handleSelectPreset(option)}
                    className={`py-2.5 px-3.5 rounded-xl text-sm font-medium transition-all duration-200 cursor-pointer text-center select-none ${
                      isSelected
                        ? "bg-blue-600 text-white shadow-md ring-2 ring-blue-400"
                        : "bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200/80 active:scale-[0.98]"
                    }`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>

            {/* Optional Custom Answer Input */}
            {isCustomMode && (
              <div className="mt-2.5">
                <input
                  ref={customInputRef}
                  type="text"
                  value={customAnswer}
                  onChange={(e) => setCustomAnswer(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && effectiveAnswer) {
                      e.preventDefault();
                      handleSubmit();
                    }
                  }}
                  placeholder="Enter a custom answer (e.g., single white line)..."
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-white text-slate-900 border border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm"
                />
              </div>
            )}

            {/* Submit Action Row with Green Rounded MUI Right Arrow Button */}
            <div className="mt-3.5 flex items-center justify-between pt-3 border-t border-slate-200/60">
              <span className="text-xs text-slate-500 font-medium truncate max-w-[280px]">
                {effectiveAnswer ? (
                  <span>
                    Selected: <strong className="text-slate-800">{effectiveAnswer}</strong>
                  </span>
                ) : (
                  "Select or enter an answer to continue"
                )}
              </span>

              <button
                type="button"
                onClick={handleSubmit}
                disabled={!effectiveAnswer}
                aria-label="Submit answer"
                className="w-11 h-11 rounded-full bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-white flex items-center justify-center shadow-md hover:shadow-lg transition-all duration-200 disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-emerald-500 disabled:active:scale-100 cursor-pointer flex-shrink-0"
              >
                <ArrowForwardRoundedIcon fontSize="small" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
