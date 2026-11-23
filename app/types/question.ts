import type AnswerOptions from "./answers";
import type { QuestionKind } from "../config/features";

export type QuestionType = "bool" | "multi" | "examples";

export type Coordinates = {
  lat: number;
  lng: number;
  heading?: number;
  pitch?: number;
};

export type QuestionRecord = {
  id: string; // UUID
  question: string;
  category: QuestionKind; // Feature flag category / kind
  question_type: QuestionType;
  options: string[];
  lat: number;
  lng: number;
  heading?: number;
  pitch?: number;
  osm_id?: string;
  verified?: boolean;
  created_at?: string;
};

export type AnswerRecord = {
  id?: string; // UUID
  question_id: string;
  answer: string;
  session_id?: string;
  created_at?: string;
};

// Frontend-friendly Question model
export type QuestionItem = {
  id: string;
  question: string;
  category: QuestionKind;
  answerOptions: AnswerOptions;
  coordinates: Coordinates;
  osmId?: string;
  verified?: boolean;
};
