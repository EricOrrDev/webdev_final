import { NextRequest, NextResponse } from "next/server";
import { supabase, isSupabaseConfigured } from "@/app/lib/supabase";
import type { QuestionRecord } from "@/app/types/question";
import type { QuestionKind } from "@/app/config/features";

// Fallback sample questions with real Bend street names when Supabase is not connected yet
const FALLBACK_QUESTIONS: QuestionRecord[] = [
  {
    id: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
    category: "sidewalk_surface",
    question: "What is the surface material of the sidewalk along Cliff near Neff?",
    question_type: "multi",
    options: ["Concrete", "Asphalt", "Brick / Pavers", "Gravel / Dirt", "No Sidewalk Visible"],
    lat: 44.0658,
    lng: -121.2758,
    heading: 193.5,
    pitch: -8,
    osm_id: "sidewalk_surface:SSW006915",
    verified: false,
  },
  {
    id: "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
    category: "crosswalk_signal",
    question: "Is there an Accessible Pedestrian Signal (APS) or push button at this crosswalk across Shields at Mt Washington?",
    question_type: "bool",
    options: ["Yes", "No"],
    lat: 44.0656,
    lng: -121.3567,
    heading: 45,
    pitch: -2,
    osm_id: "crosswalk_signal:SCW018483",
    verified: false,
  },
  {
    id: "6ec0bd7f-11c0-43da-975e-2a8ad9ebae0b",
    category: "curb_ramp_ada",
    question: "Does this curb ramp at Ogden & 9th (SE corner) have yellow tactile bump tiles?",
    question_type: "bool",
    options: ["Yes", "No"],
    lat: 44.0632,
    lng: -121.3247,
    heading: 45,
    pitch: -15,
    osm_id: "curb_ramp_ada:SRMP00139",
    verified: false,
  },
  {
    id: "c73bcdcc-2669-4bf6-81d3-e4ae73fb11fd",
    category: "crosswalk_marking",
    question: "Are there painted crosswalk markings on the pavement across Shields at Lepage?",
    question_type: "multi",
    options: [
      "Continental (zebra stripes)",
      "Standard (parallel lines)",
      "Ladder",
      "No painted markings",
    ],
    lat: 44.0656,
    lng: -121.3557,
    heading: 180,
    pitch: -5,
    osm_id: "crosswalk_marking:SCW018485",
    verified: false,
  },
  {
    id: "d84cdeff-3770-4cf7-92e4-f5bf84fc22ee",
    category: "sidewalk_width",
    question: "Is this sidewalk along Desert Sage at least 5 feet wide for wheelchair accessibility?",
    question_type: "bool",
    options: ["Yes (>= 5 ft)", "No (< 5 ft)"],
    lat: 44.0903,
    lng: -121.277,
    heading: 90,
    pitch: -10,
    osm_id: "sidewalk_width:SSW010748",
    verified: false,
  },
];

// In-memory cache for fallback mode
const memoryQuestions = [...FALLBACK_QUESTIONS];

function resolveCategory(row: Record<string, unknown>): QuestionKind {
  if (row.category && typeof row.category === "string") {
    return row.category as QuestionKind;
  }
  if (row.osm_id && typeof row.osm_id === "string" && row.osm_id.includes(":")) {
    const prefix = row.osm_id.split(":")[0];
    return prefix as QuestionKind;
  }
  return "sidewalk_surface";
}

// Fisher-Yates shuffle for randomized question & location selection
function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// GET /api/questions - Fetch randomized unverified questions filtered by active feature categories
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const limit = parseInt(searchParams.get("limit") || "15", 10);
  const unverifiedOnly = searchParams.get("unverifiedOnly") !== "false";
  const categoriesParam = searchParams.get("categories");

  const allowedCategories = categoriesParam
    ? new Set(categoriesParam.split(",").map((c) => c.trim()))
    : null;

  if (isSupabaseConfigured && supabase) {
    let query = supabase
      .from("questions")
      .select("*")
      .limit(200);

    if (unverifiedOnly) {
      query = query.eq("verified", false);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const mapped: QuestionRecord[] = (data || []).map((row) => ({
      ...row,
      category: resolveCategory(row),
    }));

    const filtered = allowedCategories
      ? mapped.filter((q) => allowedCategories.has(q.category))
      : mapped;

    const randomized = shuffleArray(filtered).slice(0, limit);

    return NextResponse.json({
      source: "supabase",
      count: randomized.length,
      questions: randomized,
    });
  }

  // Fallback mode: serve from local memory
  const filtered = unverifiedOnly
    ? memoryQuestions.filter((q) => !q.verified)
    : memoryQuestions;

  const categoryFiltered = allowedCategories
    ? filtered.filter((q) => allowedCategories.has(q.category))
    : filtered;

  const randomized = shuffleArray(categoryFiltered).slice(0, limit);

  return NextResponse.json({
    source: "fallback",
    count: randomized.length,
    questions: randomized,
  });
}

// POST /api/questions - Add a new location question
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { question, category = "sidewalk_surface", question_type, options, lat, lng, heading, pitch, osm_id } = body;

    if (!question || !question_type || lat === undefined || lng === undefined) {
      return NextResponse.json(
        { error: "Missing required fields: question, question_type, lat, lng" },
        { status: 400 }
      );
    }

    const resolvedOsmId = osm_id || `${category}:${crypto.randomUUID()}`;

    if (isSupabaseConfigured && supabase) {
      const payload: Record<string, unknown> = {
        question,
        question_type,
        options: options || (question_type === "bool" ? ["Yes", "No"] : []),
        lat: Number(lat),
        lng: Number(lng),
        heading: Number(heading || 0),
        pitch: Number(pitch || 0),
        osm_id: resolvedOsmId,
      };

      const { data, error } = await supabase
        .from("questions")
        .insert(payload)
        .select()
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json(
        { question: { ...data, category: resolveCategory(data) } },
        { status: 201 }
      );
    }

    const newQuestion: QuestionRecord = {
      id: crypto.randomUUID(),
      category: category as QuestionKind,
      question,
      question_type,
      options: options || (question_type === "bool" ? ["Yes", "No"] : []),
      lat: Number(lat),
      lng: Number(lng),
      heading: Number(heading || 0),
      pitch: Number(pitch || 0),
      osm_id: resolvedOsmId,
      verified: false,
    };

    memoryQuestions.push(newQuestion);
    return NextResponse.json({ question: newQuestion }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Invalid request body";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
