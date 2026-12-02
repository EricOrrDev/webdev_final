export type QuestionKind =
  | "sidewalk_surface"
  | "sidewalk_width"
  | "sidewalk_condition"
  | "crosswalk_signal"
  | "crosswalk_marking"
  | "curb_ramp_ada";

export type FeatureFlagConfig = {
  id: QuestionKind;
  label: string;
  description: string;
  enabled: boolean;
};

export const DEFAULT_FEATURE_FLAGS: Record<QuestionKind, FeatureFlagConfig> = {
  sidewalk_surface: {
    id: "sidewalk_surface",
    label: "Sidewalk Surface Material",
    description: "Verify if sidewalk is concrete, asphalt, pavers, or unpaved.",
    enabled: true,
  },
  crosswalk_signal: {
    id: "crosswalk_signal",
    label: "Crosswalk Signals & APS",
    description: "Verify presence of pedestrian walk signals, push buttons, and Accessible Pedestrian Signals.",
    enabled: true,
  },
  curb_ramp_ada: {
    id: "curb_ramp_ada",
    label: "Curb Ramp ADA Tactile Domes",
    description: "Verify if curb ramps have yellow bumpy tactile paving (detectable warning surfaces).",
    enabled: true,
  },
  crosswalk_marking: {
    id: "crosswalk_marking",
    label: "Crosswalk Painted Markings",
    description: "Verify crosswalk stripe patterns (continental zebra, ladder, parallel lines).",
    enabled: true,
  },
  sidewalk_width: {
    id: "sidewalk_width",
    label: "Sidewalk Width",
    description: "Verify if sidewalk width meets the 5-foot ADA wheelchair accessibility standard.",
    enabled: false,
  },
  sidewalk_condition: {
    id: "sidewalk_condition",
    label: "Sidewalk Surface Condition",
    description: "Verify vertical displacements, cracks, or severe pavement trip hazards.",
    enabled: false,
  },
};

export function getActiveCategories(flags: Record<QuestionKind, boolean>): QuestionKind[] {
  return (Object.keys(flags) as QuestionKind[]).filter((key) => flags[key]);
}

export function getDefaultActiveCategories(): QuestionKind[] {
  return (Object.keys(DEFAULT_FEATURE_FLAGS) as QuestionKind[]).filter(
    (key) => DEFAULT_FEATURE_FLAGS[key].enabled
  );
}
