import { NextRequest, NextResponse } from "next/server";
import { supabase, isSupabaseConfigured } from "@/app/lib/supabase";
import type { QuestionRecord } from "@/app/types/question";

// Fallback sample questions with UUIDs when Supabase is not connected yet
const FALLBACK_QUESTIONS: QuestionRecord[] = [
  {
    id: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
    question: "Is this sidewalk concrete or asphalt?",
    question_type: "multi",
    options: ["Concrete", "Asphalt", "Brick / Pavers", "Gravel / Unpaved"],
    lat: 47.6101,
    lng: -122.337,
    heading: 120,
    pitch: -5,
    osm_id: "way/12345678",
    verified: false,
  },
  {
    id: "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
    question: "Is there an APS (Accessible Pedestrian Signal) at this crosswalk?",
    question_type: "bool",
    options: ["Yes", "No"],
    lat: 47.6097,
    lng: -122.3331,
    heading: 45,
    pitch: 0,
    osm_id: "node/98765432",
    verified: false,
  },
  {
    id: "6ec0bd7f-11c0-43da-975e-2a8ad9ebae0b",
    question: "Is there a detectable tactile paving / bump tile on this curb ramp?",
    question_type: "bool",
    options: ["Yes", "No"],
    lat: 47.608,
    lng: -122.3355,
    heading: 210,
    pitch: -10,
    osm_id: "node/55443322",
    verified: false,
  },
  {
    id: "c73bcdcc-2669-4bf6-81d3-e4ae73fb11fd",
    question: "What type of crosswalk markings are present?",
    question_type: "multi",
    options: [
      "Continental (zebra stripes)",
      "Standard (parallel lines)",
      "Ladder / Dashed",
      "No markings visible",
    ],
    lat: 47.6062,
    lng: -122.3321,
    heading: 180,
    pitch: -2,
    osm_id: "way/87654321",
    verified: false,
  },
];

// In-memory cache for fallback mode
const memoryQuestions = [...FALLBACK_QUESTIONS];

// GET /api/questions - Fetch questions to be verified
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const limit = parseInt(searchParams.get("limit") || "10", 10);
  const unverifiedOnly = searchParams.get("unverifiedOnly") !== "false";

  if (isSupabaseConfigured && supabase) {
    let query = supabase
      .from("questions")
      .select("*")
      .limit(limit);

    if (unverifiedOnly) {
      query = query.eq("verified", false);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      source: "supabase",
      count: data.length,
      questions: data,
    });
  }

  // Fallback mode: serve from local memory
  const filtered = unverifiedOnly
    ? memoryQuestions.filter((q) => !q.verified)
    : memoryQuestions;

  return NextResponse.json({
    source: "fallback",
    note: "Supabase not connected yet. Add credentials in .env.local to query your live Supabase DB.",
    count: filtered.slice(0, limit).length,
    questions: filtered.slice(0, limit),
  });
}

// POST /api/questions - Add a new location question
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { question, question_type, options, lat, lng, heading, pitch, osm_id } = body;

    if (!question || !question_type || lat === undefined || lng === undefined) {
      return NextResponse.json(
        { error: "Missing required fields: question, question_type, lat, lng" },
        { status: 400 }
      );
    }

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from("questions")
        .insert({
          question,
          question_type,
          options: options || (question_type === "bool" ? ["Yes", "No"] : []),
          lat: Number(lat),
          lng: Number(lng),
          heading: Number(heading || 0),
          pitch: Number(pitch || 0),
          osm_id: osm_id || null,
        })
        .select()
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({ question: data }, { status: 201 });
    }

    // Fallback mode: add to in-memory list
    const newQuestion: QuestionRecord = {
      id: crypto.randomUUID(),
      question,
      question_type,
      options: options || (question_type === "bool" ? ["Yes", "No"] : []),
      lat: Number(lat),
      lng: Number(lng),
      heading: Number(heading || 0),
      pitch: Number(pitch || 0),
      osm_id,
      verified: false,
    };

    memoryQuestions.push(newQuestion);
    return NextResponse.json({ question: newQuestion }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Invalid request body";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
