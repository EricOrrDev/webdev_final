import { NextRequest, NextResponse } from "next/server";
import { supabase, isSupabaseConfigured } from "@/app/lib/supabase";
import type { AnswerRecord } from "@/app/types/question";

// In-memory answer storage for fallback mode
const memoryAnswers: AnswerRecord[] = [];

// POST /api/answers - Submit an answer for a specific question
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { questionId, answer, sessionId } = body;

    if (!questionId || !answer) {
      return NextResponse.json(
        { error: "Both questionId and answer are required" },
        { status: 400 }
      );
    }

    if (isSupabaseConfigured && supabase) {
      // 1. Insert answer with foreign key question_id
      const { data: answerRow, error: insertError } = await supabase
        .from("answers")
        .insert({
          question_id: questionId,
          answer,
          session_id: sessionId || null,
        })
        .select()
        .single();

      if (insertError) {
        return NextResponse.json({ error: insertError.message }, { status: 500 });
      }

      // 2. Count matching answers to determine verification
      const { data: matchingRows } = await supabase
        .from("answers")
        .select("id")
        .eq("question_id", questionId)
        .eq("answer", answer);

      const matchingCount = matchingRows?.length || 1;
      const isVerified = matchingCount >= 3;

      if (isVerified) {
        await supabase
          .from("questions")
          .update({ verified: true })
          .eq("id", questionId);
      }

      return NextResponse.json(
        {
          success: true,
          answer: answerRow,
          verification: {
            matchingAnswers: matchingCount,
            verified: isVerified,
            threshold: 3,
          },
        },
        { status: 201 }
      );
    }

    // Fallback mode: store in memory
    const newAnswer: AnswerRecord = {
      id: crypto.randomUUID(),
      question_id: questionId,
      answer,
      session_id: sessionId,
      created_at: new Date().toISOString(),
    };
    memoryAnswers.push(newAnswer);

    const matchingCount = memoryAnswers.filter(
      (a) => a.question_id === questionId && a.answer === answer
    ).length;

    return NextResponse.json(
      {
        success: true,
        source: "fallback",
        answer: newAnswer,
        verification: {
          matchingAnswers: matchingCount,
          verified: matchingCount >= 3,
          threshold: 3,
        },
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Invalid JSON request body";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

// GET /api/answers - View submitted answers (optionally filtered by questionId)
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const questionId = searchParams.get("questionId");

  if (isSupabaseConfigured && supabase) {
    let query = supabase.from("answers").select("*").order("created_at", { ascending: false });
    if (questionId) {
      query = query.eq("question_id", questionId);
    }
    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ count: data.length, answers: data });
  }

  // Fallback mode
  const filtered = questionId
    ? memoryAnswers.filter((a) => a.question_id === questionId)
    : memoryAnswers;

  return NextResponse.json({ count: filtered.length, answers: filtered });
}
