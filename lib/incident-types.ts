import type { IncidentType } from "@/lib/types";

/** Every incident type, in the order screens list them, with the words people see. */
export const INCIDENT_TYPES: IncidentType[] = ["near_miss", "first_aid", "recordable", "property_damage", "illness"];

export const INCIDENT_TYPE_LABEL: Record<IncidentType, string> = {
  near_miss: "Near miss",
  first_aid: "First aid",
  recordable: "Recordable injury",
  property_damage: "Property damage",
  illness: "Illness",
};

/** The investigation template's contributing factors. */
export const INVESTIGATION_FACTORS = ["Equipment or tools", "PPE", "Procedure or permit", "Training", "Supervision", "Work area", "Weather", "Fatigue or rushing", "Communication"];
