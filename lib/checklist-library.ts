import type { ChecklistItem, HazardCategory, IncidentField, InspectionTemplate, PermitType, RiskLevel } from "@/lib/types";

/**
 * Ready-made checklists built from the client's sample forms (Dec 2026). They keep most of
 * the content, not the paper layout: duplicates and out-of-date items (COVID-19) are dropped,
 * and statements are worded so that the first answer is always the safe one.
 * Regulation references should be confirmed by a safety professional before production use.
 */

/** [statement, hazard title if it fails, risk, regulation if not the section's] */
type Row = [string, string, RiskLevel, string?];
type Section = {
  name: string;
  category: HazardCategory;
  ref: string;
  remedy: string;
  /** Work that may not be on site: the whole section can be marked "Not on site". */
  optional?: boolean;
  rows: Row[];
};

function items(sections: Section[]): ChecklistItem[] {
  return sections.flatMap((s, si) =>
    s.rows.map(([label, title, risk, ref], i) => ({
      id: `s${si + 1}_${i + 1}`,
      label,
      section: s.name,
      sectionOptional: s.optional,
      hazard: {
        category: s.category,
        title,
        regulatoryReference: ref ?? s.ref,
        risk,
        scene: "generic" as const,
        narrative: `Marked on the checklist under ${s.name}.`,
        remedy: s.remedy,
      },
    }))
  );
}

const weekly: Section[] = [
  {
    name: "Site information", category: "Housekeeping", ref: "OSHA 1926.20(b)", remedy: "Bring site postings and records up to date",
    rows: [
      ["Items from the previous inspection are closed out", "Previous inspection items still open", "medium"],
      ["Company forms and safety posters are posted", "Required postings missing", "low"],
      ["Emergency numbers, first aiders and hospital directions are posted", "Emergency information not posted", "medium", "OSHA 1926.50(f)"],
      ["Eyewash station is in place and in good condition", "Eyewash station missing or defective", "medium", "OSHA 1926.50(g)"],
      ["JHAs and daily pre-task plans are complete and available", "JHA or pre-task plan missing", "medium"],
      ["Toolbox talks are up to date (at least weekly)", "Toolbox talks behind", "low", "OSHA 1926.21(b)"],
      ["Incidents and near misses have been investigated", "Incident not investigated", "medium"],
      ["Safety data sheets are current and accessible", "Safety data sheets not available", "medium", "OSHA 1926.59"],
      ["Work areas are signed and barricaded", "Work area not signed or barricaded", "medium", "OSHA 1926.200"],
    ],
  },
  {
    name: "Housekeeping", category: "Housekeeping", ref: "OSHA 1926.25", remedy: "Clean up the area and name a daily housekeeping owner",
    rows: [
      ["Work areas are neat and tidy", "Poor housekeeping", "low"],
      ["Walkways and passageways are clear", "Walkway obstructed", "medium"],
      ["Lighting is adequate", "Poor lighting", "medium", "OSHA 1926.56(a)"],
      ["Cords and leads are protected or off the floor", "Cords creating a trip hazard", "medium"],
      ["Protruding nails are removed or bent over", "Protruding nails", "medium"],
      ["Waste containers are provided and emptied", "Waste not removed", "low"],
      ["Toilets and washing facilities are clean and sufficient", "Sanitary facilities inadequate", "low", "OSHA 1926.51"],
      ["Drinking water is provided", "Drinking water not provided", "medium", "OSHA 1926.51(a)"],
    ],
  },
  {
    name: "Fire prevention", category: "Fire Protection", ref: "OSHA 1926.150", remedy: "Restore fire protection before work continues",
    rows: [
      ["Extinguishers are adequate, inspected monthly and accessible", "Extinguisher missing, blocked or not inspected", "high"],
      ["No-smoking rule is posted and followed near flammables", "Smoking rule not enforced", "high", "OSHA 1926.151"],
      ["Crew know extinguisher use and the fire procedure", "Crew not trained in fire procedure", "medium"],
      ["Flammables and combustibles are stored properly", "Improper flammable storage", "high", "OSHA 1926.152"],
      ["Exits are marked and unobstructed", "Exit blocked or unmarked", "high", "OSHA 1926.34"],
      ["Temporary heaters are used safely", "Unsafe temporary heating", "high", "OSHA 1926.154"],
    ],
  },
  {
    name: "PPE", category: "PPE", ref: "OSHA 1926.95", remedy: "Provide the PPE and brief the crew",
    rows: [
      ["PPE is maintained and workers are trained to use it", "PPE not maintained or crew not trained", "medium"],
      ["Hard hats are worn", "Missing hard hat", "high", "OSHA 1926.100(a)"],
      ["Eye and face protection is worn", "Missing eye protection", "medium", "OSHA 1926.102"],
      ["Safety boots are worn", "Improper footwear", "medium", "OSHA 1926.96"],
      ["High-visibility clothing is worn", "Missing high-visibility vest", "medium"],
      ["Hearing protection is worn where required", "Missing hearing protection", "medium", "OSHA 1926.101"],
      ["Respirators are used where required", "Respirator not used", "high", "OSHA 1926.103"],
      ["Gloves and task-specific protection are worn", "Missing task-specific PPE", "medium"],
    ],
  },
  {
    name: "Fall protection", category: "Fall Protection", ref: "OSHA 1926.501", remedy: "Stop the exposed work until fall protection is in place",
    rows: [
      ["Guardrails and cables are properly installed", "Guardrail missing or defective", "critical", "OSHA 1926.502(b)"],
      ["Fall protection and rescue plans are in place", "No fall protection or rescue plan", "high", "OSHA 1926.502(d)"],
      ["Workers and supervisors are trained", "Fall protection training missing", "high", "OSHA 1926.503"],
      ["Harnesses are inspected and worn correctly", "Harness not inspected or worn incorrectly", "critical", "OSHA 1926.502(d)"],
      ["Everyone exposed to a fall of 6 ft or more is protected", "Worker exposed to fall", "critical"],
      ["People below are protected from falling objects", "No falling-object protection", "high", "OSHA 1926.501(c)"],
      ["Floor and wall openings are covered or guarded", "Unprotected opening", "critical"],
      ["Materials are kept back from edges", "Materials stored at edge", "high"],
    ],
  },
  {
    name: "Electrical", category: "Electrical", ref: "OSHA 1926.405", remedy: "Take out of service until corrected by a qualified person",
    rows: [
      ["Extension cords are undamaged with ground pins intact", "Damaged extension cord", "high"],
      ["GFCI protection is used", "Missing GFCI protection", "high", "OSHA 1926.404(b)(1)"],
      ["Lockout/tagout is being followed", "Lockout/tagout not applied", "critical", "OSHA 1926.417"],
      ["Boxes and panels are covered; live parts are guarded", "Exposed live parts", "critical", "OSHA 1926.403"],
      ["Panels have 36 in. of clear working space", "Panel clearance obstructed", "medium", "OSHA 1926.403(i)(1)"],
      ["Temporary lights are guarded and in good condition", "Damaged temporary lighting", "medium"],
      ["Overhead and concealed lines are located and marked", "Power line not located or marked", "critical", "OSHA 1926.416(a)"],
      ["Electrical danger signs are in place", "Electrical warning signs missing", "medium"],
    ],
  },
  {
    name: "Tools", category: "Equipment", ref: "OSHA 1926.300", remedy: "Tag out the tool until repaired or replaced",
    rows: [
      ["Tools are inspected and in good condition", "Defective tool in use", "medium"],
      ["Guards are in place", "Tool guard missing", "high", "OSHA 1926.300(b)"],
      ["Electric tools are grounded or double insulated", "Tool not grounded", "high", "OSHA 1926.302(a)"],
      ["Damaged tools are tagged and removed", "Damaged tool not removed", "medium"],
      ["The right tool is used safely for the job", "Wrong or unsafe tool use", "medium"],
      ["Powder-actuated tool operators are trained", "Untrained powder-actuated tool operator", "high", "OSHA 1926.302(e)"],
    ],
  },
  {
    name: "Material handling", category: "Housekeeping", ref: "OSHA 1926.250", remedy: "Re-stack or secure the material",
    rows: [
      ["Materials are stacked and secured", "Unstable material storage", "medium"],
      ["Workers lift properly, with enough people", "Unsafe manual lifting", "medium"],
      ["Hazardous materials are handled to the SDS", "Chemical handling not to SDS", "high", "OSHA 1926.59"],
    ],
  },
  {
    name: "Ladders", category: "Fall Protection", ref: "OSHA 1926.1053", remedy: "Remove or correct the ladder before use", optional: true,
    rows: [
      ["Ladders are inspected, undamaged and right for the task", "Defective or wrong ladder", "high"],
      ["Ladders extend at least 36 in. above the landing", "Ladder too short at landing", "high"],
      ["Ladders are secured and set at a 4:1 angle", "Ladder not secured", "high"],
      ["Stepladders are fully open; top two steps are not used", "Unsafe stepladder use", "high"],
      ["Metal ladders are kept away from electrical hazards", "Metal ladder near electrical hazard", "critical"],
      ["Ladders do not block exits or walkways", "Ladder blocking access", "medium"],
    ],
  },
  {
    name: "Scaffolding", category: "Fall Protection", ref: "OSHA 1926.451", remedy: "Red-tag the scaffold until a competent person clears it", optional: true,
    rows: [
      ["Tag system is in place and inspected each shift", "Scaffold not inspected or tagged", "high"],
      ["Footing is sound; scaffold is plumb, braced and tied", "Scaffold unstable", "critical"],
      ["Guardrails, midrails and toe boards are in place", "Scaffold guardrail missing", "critical"],
      ["Planking is complete and sound", "Scaffold planking defective", "high"],
      ["Safe access is provided", "No safe scaffold access", "high"],
      ["Platforms are free of debris, ice and trip hazards", "Scaffold platform obstructed", "medium"],
    ],
  },
  {
    name: "Cranes & hoists", category: "Cranes & Lifting", ref: "OSHA 1926.1412", remedy: "Stop lifting until corrected", optional: true,
    rows: [
      ["Operators are certified and riggers qualified", "Unqualified operator or rigger", "critical", "OSHA 1926.1427"],
      ["Slings, chains, hooks and cables are undamaged", "Damaged rigging", "critical", "OSHA 1926.251"],
      ["Load chart is in the cab; inspection records are current", "Crane chart or records missing", "high"],
      ["Crane is on firm support with outriggers as required", "Crane not properly supported", "critical", "OSHA 1926.1402"],
      ["Swing radius and lift area are barricaded", "Lift area not barricaded", "high", "OSHA 1926.1424"],
      ["Power line clearance is maintained", "Power line clearance not maintained", "critical", "OSHA 1926.1408"],
      ["Trained signal person and standard signals are used", "No qualified signal person", "high", "OSHA 1926.1428"],
      ["Tag lines control the load", "Load not controlled", "high"],
    ],
  },
  {
    name: "Equipment & vehicles", category: "Equipment", ref: "OSHA 1926.601", remedy: "Park the machine until repaired", optional: true,
    rows: [
      ["Operators are licensed or qualified", "Unqualified operator", "high"],
      ["Inspection and maintenance records are current", "Equipment inspection overdue", "medium"],
      ["Brakes, lights, horn and back-up alarm work", "Brake, light or alarm defect", "high"],
      ["Moving parts are guarded and cab glass is sound", "Equipment guard or glass defect", "medium"],
      ["Correct fire extinguisher is on board", "Extinguisher missing on equipment", "medium"],
      ["Site traffic routes are maintained and controlled", "Traffic not controlled", "high"],
      ["Load limits are respected; workers are carried safely", "Overloaded or unsafe transport", "high"],
    ],
  },
  {
    name: "Excavation", category: "Excavation", ref: "OSHA 1926.651", remedy: "Keep people out until a competent person clears it", optional: true,
    rows: [
      ["Excavation permit is complete and approved", "Excavation without permit", "high"],
      ["Utility locates are reviewed and marked", "Utilities not located", "critical", "OSHA 1926.651(b)"],
      ["Competent person is supervising", "No competent person", "critical", "OSHA 1926.651(k)"],
      ["Sloping, shoring or trench box is in place", "No cave-in protection", "critical", "OSHA 1926.652(a)"],
      ["Spoil and equipment are kept at least 2 ft back", "Spoil too close to edge", "high", "OSHA 1926.651(j)"],
      ["Safe access is within 25 ft of workers", "No safe way out of excavation", "critical", "OSHA 1926.651(c)"],
      ["Edges are barricaded", "Excavation not barricaded", "high"],
    ],
  },
  {
    name: "Hot work", category: "Fire Protection", ref: "OSHA 1926.352", remedy: "Stop hot work until the area is made safe", optional: true,
    rows: [
      ["Hot work permit is in place", "Hot work without permit", "critical"],
      ["Operators are qualified", "Unqualified hot work operator", "high"],
      ["Cylinders are upright, secured and stored apart", "Cylinder not secured", "high", "OSHA 1926.350"],
      ["Hoses and equipment are in good condition", "Defective welding equipment", "high", "OSHA 1926.350"],
      ["Ventilation is adequate", "Poor welding ventilation", "high", "OSHA 1926.353"],
      ["Screens or blankets and a fire watch are in place", "No fire watch or screens", "critical"],
    ],
  },
  {
    name: "Concrete & masonry", category: "Equipment", ref: "OSHA 1926.701", remedy: "Stop the work until a competent person clears it", optional: true,
    rows: [
      ["Forms, shoring and bracing are adequate", "Inadequate formwork", "critical", "OSHA 1926.703"],
      ["Exposed rebar is capped", "Impalement hazard", "high", "OSHA 1926.701(b)"],
      ["Truck movement is controlled", "Truck movement not controlled", "high"],
      ["Masonry loads and storage are within limits", "Masonry overloaded", "high", "OSHA 1926.706"],
    ],
  },
  {
    name: "Steel erection", category: "Fall Protection", ref: "OSHA 1926.760", remedy: "Stop the work until protected", optional: true,
    rows: [
      ["Perimeter cable or fall restraint is in place", "Steel edge not protected", "critical"],
      ["Decking is tight and secured; openings are guarded", "Loose decking or open hole", "critical", "OSHA 1926.754"],
      ["People below are protected from falling objects", "No overhead protection", "high", "OSHA 1926.759"],
    ],
  },
  {
    name: "Demolition", category: "Equipment", ref: "OSHA 1926.850", remedy: "Stop demolition until controlled", optional: true,
    rows: [
      ["JHA and work procedure are reviewed with the crew", "Demolition not briefed", "high"],
      ["Area is posted and controlled", "Demolition area not controlled", "high"],
      ["Adjacent structures and public walkways are protected", "Adjacent area not protected", "critical"],
      ["Material chutes are used where required", "No material chute", "high", "OSHA 1926.852"],
    ],
  },
];

const audit: Section[] = [
  {
    name: "Planning", category: "Housekeeping", ref: "OSHA 1926.20(b)", remedy: "Update the JSA and brief the crew",
    rows: [
      ["Open action items for this site have been reviewed", "Action items not followed up", "medium"],
      ["JSA is effective and addresses the hazards", "JSA does not cover the hazards", "high"],
      ["JSA meeting covers hazards and involves employees", "Crew not involved in JSA", "medium"],
      ["JSA is updated when conditions change", "JSA not updated", "medium"],
      ["Work is planned so people stay out of unsafe positions", "Poorly planned work", "high"],
    ],
  },
  {
    name: "General site", category: "Housekeeping", ref: "OSHA 1926.25", remedy: "Correct the site condition",
    rows: [
      ["Housekeeping is well maintained", "Poor housekeeping", "low"],
      ["Aisles and passageways are unobstructed", "Passageway obstructed", "medium"],
      ["Slip and trip hazards are marked or blocked off", "Unmarked trip hazard", "medium"],
      ["Lighting is adequate in all areas", "Poor lighting", "medium", "OSHA 1926.56"],
      ["First aid kit is fully stocked", "First aid kit not stocked", "medium", "OSHA 1926.50"],
      ["Extinguishers are maintained and inspected", "Extinguisher not inspected", "high", "OSHA 1926.150"],
      ["Chemicals are stored correctly", "Improper chemical storage", "high", "OSHA 1926.59"],
      ["Vehicle traffic is well controlled", "Traffic not controlled", "high"],
      ["Overhead and impalement hazards are protected", "Overhead or impalement hazard", "high"],
      ["Stairs and platforms are correct and clear", "Stair or platform defect", "medium", "OSHA 1926.1052"],
    ],
  },
  {
    name: "PPE", category: "PPE", ref: "OSHA 1926.95", remedy: "Provide the PPE and brief the crew",
    rows: [
      ["Hard hats are worn", "Missing hard hat", "high", "OSHA 1926.100(a)"],
      ["Safety glasses are worn", "Missing eye protection", "medium", "OSHA 1926.102"],
      ["Gloves are worn", "Missing gloves", "medium"],
      ["High-visibility clothing is worn", "Missing high-visibility vest", "medium"],
      ["Hearing protection is worn where required", "Missing hearing protection", "medium", "OSHA 1926.101"],
      ["Task PPE is worn (face shield, respirator)", "Missing task-specific PPE", "medium"],
      ["Required-PPE signs are posted", "PPE signs missing", "low"],
      ["Arc flash gear is correct; rubber goods are inspected", "Arc flash gear not correct", "critical", "NFPA 70E"],
    ],
  },
  {
    name: "Work at height", category: "Fall Protection", ref: "OSHA 1926.501", remedy: "Stop exposed work until protected",
    rows: [
      ["100% fall protection above 6 ft", "Worker exposed to fall", "critical"],
      ["Wall and floor openings are covered or guarded", "Unprotected opening", "critical"],
      ["Harnesses are inspected and stored properly", "Harness not inspected", "high", "OSHA 1926.502(d)"],
      ["Fall protection is worn in lifts where required", "No fall protection in lift", "critical", "OSHA 1926.453"],
      ["Ladders are inspected, safe and well positioned", "Unsafe ladder", "high", "OSHA 1926.1053"],
      ["Scaffolds are properly erected", "Scaffold defect", "high", "OSHA 1926.451"],
    ],
  },
  {
    name: "Electrical", category: "Electrical", ref: "OSHA 1926.405", remedy: "Take out of service until corrected",
    rows: [
      ["Live parts are guarded", "Exposed live parts", "critical", "OSHA 1926.403"],
      ["GFCI inspections are complete", "GFCI not inspected", "high", "OSHA 1926.404(b)"],
      ["Temporary power and lighting are safe", "Unsafe temporary power", "high"],
      ["Cords are in good condition", "Damaged extension cord", "high"],
      ["LOTO is used correctly", "Lockout/tagout not applied", "critical", "OSHA 1926.417"],
      ["Panels have 36 in. clearance", "Panel clearance obstructed", "medium", "OSHA 1926.403(i)(1)"],
      ["Electrical rooms are marked authorized only", "Electrical room not marked", "medium"],
    ],
  },
  {
    name: "Safe positions", category: "Equipment", ref: "OSHA 1926.20(b)", remedy: "Stop and re-brief the crew",
    rows: [
      ["Employees stay clear of strike zones", "Worker in strike zone", "high"],
      ["Safe working distances are kept", "Safe distance not kept", "high"],
      ["Hands and arms are clear of pinch points", "Pinch point exposure", "high"],
      ["Communication and line of sight are maintained", "Poor communication", "medium"],
    ],
  },
  {
    name: "High-risk work", category: "Equipment", ref: "OSHA 1926.21(b)", remedy: "Stop the work until controls are in place", optional: true,
    rows: [
      ["Hot work procedures are followed", "Hot work procedure not followed", "critical", "OSHA 1926.352"],
      ["Trenches and excavations are protected", "Unprotected excavation", "critical", "OSHA 1926.652"],
      ["Confined space entries are permitted and attended", "Uncontrolled confined space entry", "critical", "OSHA 1926.1204"],
      ["Heavy equipment is operated safely", "Unsafe equipment operation", "high", "OSHA 1926.601"],
    ],
  },
  {
    name: "Training", category: "Housekeeping", ref: "OSHA 1926.21(b)", remedy: "Arrange training before the task continues",
    rows: [
      ["Employees attended safety orientation", "Orientation missing", "medium"],
      ["Employees have task training (LOTO, lift, NFPA 70E)", "Task training missing", "high"],
      ["JHAs are created when necessary", "JHA missing", "medium"],
    ],
  },
  {
    name: "Employee interview", category: "Housekeeping", ref: "OSHA 1926.21(b)", remedy: "Follow up with the crew and their supervisor", optional: true,
    rows: [
      ["Employee knows this week's toolbox talk topic", "Toolbox talk not retained", "low"],
      ["Employee feels able to stop unsafe work", "Stop-work authority not understood", "high"],
      ["Employee says concerns are handled quickly", "Safety concerns not handled", "medium"],
      ["Employee rates the safety program good", "Safety program rated poorly", "low"],
      ["Employee has no open safety concern", "Employee raised a safety concern", "medium"],
    ],
  },
];

const equipment: Section[] = [
  {
    name: "Safety devices", category: "Equipment", ref: "OSHA 1926.601(b)", remedy: "Tag out until repaired",
    rows: [
      ["Seat belt and back-up alarm", "Seat belt or alarm defect", "high"],
      ["Fire extinguisher (5 lb ABC minimum)", "Extinguisher missing", "medium"],
      ["Capacity chart", "Capacity chart missing", "high"],
      ["Horn", "Horn inoperable", "medium"],
      ["Lights", "Lights inoperable", "medium"],
      ["Brakes", "Brake defect", "critical"],
      ["Parking brake", "Parking brake defect", "critical"],
      ["Steering", "Steering defect", "critical"],
    ],
  },
  {
    name: "Fluids & engine", category: "Equipment", ref: "OSHA 1926.601(b)", remedy: "Park until serviced",
    rows: [
      ["Engine, hydraulic and transmission oil", "Low oil", "medium"],
      ["Coolant", "Low coolant", "medium"],
      ["Brake fluid", "Low brake fluid", "high"],
      ["Battery", "Battery defect", "medium"],
      ["Fan belt", "Fan belt defect", "medium"],
      ["Radiator (blown out and clear)", "Radiator blocked", "low"],
      ["Free of oil and hydraulic leaks", "Fluid leak", "high"],
      ["Free of fuel leaks", "Fuel leak", "critical"],
    ],
  },
  {
    name: "Controls", category: "Equipment", ref: "OSHA 1926.601(b)", remedy: "Tag out until repaired",
    rows: [
      ["Attachment", "Attachment defect", "high"],
      ["Attachment control", "Attachment control defect", "high"],
      ["Lift control", "Lift control defect", "critical"],
      ["Tilt control", "Tilt control defect", "high"],
      ["Mast and chains", "Mast or chain defect", "critical"],
    ],
  },
  {
    name: "Body & ground", category: "Equipment", ref: "OSHA 1926.601(b)", remedy: "Park until corrected",
    rows: [
      ["Tires", "Tire defect", "high"],
      ["Chassis and cage", "Chassis or cage defect", "high"],
      ["Free of new damage", "New damage found", "medium"],
      ["Site conditions for this machine", "Ground not safe for machine", "high"],
    ],
  },
];

const excavation: Section[] = [
  {
    name: "Cave-in protection", category: "Excavation", ref: "OSHA 1926.652", remedy: "Keep people out until the competent person clears it",
    rows: [
      ["Protective system suits the soil and depth", "No cave-in protection", "critical"],
      ["Cuts over 20 ft have a registered engineer's approval", "Deep cut without engineer approval", "critical"],
      ["Excavation face is free of cracks", "Cracks in excavation face", "critical", "OSHA 1926.651(k)"],
      ["Adjacent structures are stabilized", "Adjacent structure not stabilized", "critical", "OSHA 1926.651(i)"],
      ["Shield extends at least 18 in. above the surrounding area", "Shield too low", "critical"],
      ["Cut is no more than 2 ft below the shield", "Cut too deep below shield", "critical"],
      ["Spoil is at least 2 ft back from the edge", "Spoil too close to edge", "high", "OSHA 1926.651(j)"],
    ],
  },
  {
    name: "Access", category: "Excavation", ref: "OSHA 1926.651(c)", remedy: "Provide safe access and barricades before entry",
    rows: [
      ["Way out is within 25 ft of every worker", "No safe way out", "critical"],
      ["Excavation is properly barricaded", "Excavation not barricaded", "high"],
      ["Walkways over the cut are 20 in. wide and 2 ft past both edges", "Unsafe crossing", "high", "OSHA 1926.651(l)"],
      ["Walkways have guardrails", "Crossing without guardrails", "high", "OSHA 1926.651(l)"],
    ],
  },
  {
    name: "Traffic", category: "Excavation", ref: "OSHA 1926.651(e)", remedy: "Separate people and machines",
    rows: [
      ["Workers are protected from vehicles and mobile equipment", "Worker exposed to traffic", "high", "OSHA 1926.651(d)"],
      ["Mobile equipment has a working warning system", "No equipment warning system", "high", "OSHA 1926.651(f)"],
      ["People are clear of equipment operating in the cut", "Worker near operating equipment", "critical"],
    ],
  },
  {
    name: "Water & air", category: "Excavation", ref: "OSHA 1926.651(g)", remedy: "Keep people out until tested and controlled",
    rows: [
      ["Cut is free of water, or water is controlled", "Water in excavation", "high", "OSHA 1926.651(h)"],
      ["Atmosphere is safe, or the hazard is controlled", "Possible hazardous atmosphere", "critical"],
      ["Air has been tested where needed", "Air not tested", "critical"],
      ["Emergency equipment is ready where needed", "No emergency equipment", "high"],
    ],
  },
];

const base = { companyId: "co_besco", evidenceRequirement: "optional", aiAnalysisEnabled: false } as const;

export const CHECKLIST_LIBRARY: InspectionTemplate[] = [
  {
    ...base,
    id: "t_weekly_site",
    name: "Weekly Site Inspection",
    description: "Full site walk. Skip the trades that are not on site.",
    cadence: "weekly",
    answerScale: "rating",
    leadOnly: true,
    fields: [{ id: "subs", label: "Subcontractors on site", kind: "text", required: false }],
    checklist: items(weekly),
  },
  {
    ...base,
    id: "t_safety_audit",
    name: "Safety Manager Audit",
    description: "Job site audit with an employee interview.",
    cadence: "as_needed",
    leadOnly: true,
    fields: [
      { id: "headcount", label: "Employees on site", kind: "text", required: true },
      { id: "tbt", label: "This week's toolbox talk topic", kind: "text", required: false },
    ],
    checklist: items(audit),
  },
  {
    ...base,
    id: "t_equipment_daily",
    name: "Daily Equipment Inspection",
    description: "Before using a forklift, loader or similar machine.",
    cadence: "before_use",
    answerScale: "condition",
    equipment: "other",
    fields: [{ id: "hours", label: "Hour meter", kind: "text", required: true }],
    checklist: items(equipment),
  },
  {
    ...base,
    id: "t_excavation_daily",
    name: "Daily Excavation Inspection",
    description: "By the competent person, before anyone enters.",
    cadence: "before_use",
    leadOnly: true,
    fields: [
      { id: "competent", label: "Competent person", kind: "text", required: true },
      { id: "soil", label: "Soil type", kind: "choice", options: ["Type A", "Type B", "Type C"], required: true },
      { id: "system", label: "Protective system", kind: "choice", options: ["Sloping", "Benching", "Shoring", "Shielding"], required: true },
    ],
    checklist: items(excavation),
  },
];

/** A precaution on a pre-task plan or permit: confirmed (or N/A) before work starts. */
const precautions = (name: string, category: HazardCategory, ref: string, rows: string[]): Section => ({
  name,
  category,
  ref,
  remedy: "Make it safe before the work starts",
  rows: rows.map((r) => [r, `Not in place: ${r}`, "high"]),
});

const ptp: Section[] = [
  precautions("Before we start", "Housekeeping", "OSHA 1926.21(b)", [
    "The JHA for this task has been reviewed with the crew",
    "Everyone is trained and fit for the task",
    "Permits needed for this work are in place",
    "Weather and site conditions are safe to work in",
    "Other trades nearby know what we are doing",
  ]),
  precautions("People & PPE", "PPE", "OSHA 1926.95", [
    "Required PPE is worn and in good condition",
    "Fall protection is in place above 6 ft",
    "Everyone knows they can stop unsafe work",
  ]),
  precautions("Area & equipment", "Equipment", "OSHA 1926.20(b)", [
    "Work area is clear, lit and barricaded",
    "Tools and equipment have been inspected",
    "Energy is isolated and locked out where needed",
    "Overhead, underground and pinch-point hazards are identified",
  ]),
  precautions("Emergency", "Fire Protection", "OSHA 1926.35", [
    "Everyone knows the muster point and emergency number",
    "First-aid kit and extinguisher are close by",
  ]),
];

type PermitForm = { type: PermitType; description: string; category: HazardCategory; ref: string; fields: IncidentField[]; rows: string[] };
const text = (id: string, label: string, required = true): IncidentField => ({ id, label, kind: "text", required });
const choice = (id: string, label: string, options: string[]): IncidentField => ({ id, label, kind: "choice", options, required: true });

const PERMIT_FORMS: PermitForm[] = [
  {
    type: "Hot Work", description: "Welding, cutting, brazing, grinding", category: "Fire Protection", ref: "OSHA 1926.352",
    fields: [choice("watch", "Fire watch after work", ["30 min", "60 min", "2 hours"]), text("operator", "Operator")],
    rows: ["Combustibles are cleared or shielded within 35 ft", "A working extinguisher is at the work point", "A trained fire watch is posted", "Openings in floors and walls are covered", "Sprinklers are in service; detectors nearby are isolated", "Cylinders are secured and hoses checked", "Ventilation is adequate"],
  },
  {
    type: "Confined Space", description: "Vaults, pits, tanks, manholes", category: "Equipment", ref: "OSHA 1926.1204",
    fields: [text("space", "Space being entered"), text("o2", "Oxygen % (19.5–23.5)"), text("lel", "Flammable gas, % LEL (under 10)"), text("h2s", "H2S ppm (under 10)"), text("co", "CO ppm (under 35)"), text("entrants", "Entrants")],
    rows: ["Air has been tested and readings are within limits", "Continuous air monitoring is in place", "An attendant stays outside at all times", "Ventilation is running where needed", "Energy and pipework are isolated", "Rescue plan and retrieval equipment are ready", "Entrants and attendant can communicate"],
  },
  {
    type: "Excavation", description: "Trenching, potholing, digging", category: "Excavation", ref: "OSHA 1926.651",
    fields: [text("depth", "Depth (ft)"), choice("soil", "Soil type", ["Type A", "Type B", "Type C"]), choice("system", "Protective system", ["Sloping", "Benching", "Shoring", "Shielding", "Not needed"]), text("competent", "Competent person")],
    rows: ["Utilities are located and marked", "Protective system is in place at 5 ft or deeper", "Safe way out is within 25 ft of every worker", "Spoil is at least 2 ft back from the edge", "Edges are barricaded", "Competent person has inspected it today"],
  },
  {
    type: "Energized Work", description: "Work on or near live parts", category: "Electrical", ref: "NFPA 70E 130.2",
    fields: [text("equipment", "Circuit or equipment"), text("voltage", "Voltage"), text("why", "Why it can't be de-energized"), choice("ppe", "Arc-flash PPE category", ["1", "2", "3", "4"])],
    rows: ["De-energizing has been ruled out", "Shock and arc-flash boundaries are set and barricaded", "Arc-rated PPE is worn for the incident energy", "Insulated tools and rubber goods are inspected", "Everyone is NFPA 70E qualified", "A second qualified person is present"],
  },
  {
    type: "Work at Height", description: "Roofs, edges, lifts, scaffolds", category: "Fall Protection", ref: "OSHA 1926.501",
    fields: [text("height", "Working height (ft)"), choice("access", "Access", ["Ladder", "Scaffold", "Scissor or boom lift", "Roof or edge"])],
    rows: ["Guardrails or personal fall arrest are in place", "Harnesses are inspected today", "Anchor points are rated and checked", "The area below is barricaded", "Rescue plan is ready", "Wind and weather are within limits"],
  },
  {
    type: "Critical Lift", description: "Crane and heavy or blind lifts", category: "Cranes & Lifting", ref: "OSHA 1926.1400",
    fields: [text("load", "Load weight"), text("crane", "Crane"), text("operator", "Operator"), text("capacity", "% of crane capacity")],
    rows: ["Lift plan is reviewed with the crew", "Operator is certified; rigger and signal person are qualified", "Rigging is inspected", "Ground is firm and outriggers are set", "Swing radius is barricaded", "Power-line clearance is kept", "Wind is within limits"],
  },
  {
    type: "LOTO", description: "Lockout/tagout of energy sources", category: "Electrical", ref: "OSHA 1926.417",
    fields: [text("equipment", "Equipment locked out"), text("points", "Isolation points"), text("locks", "Lock numbers")],
    rows: ["All energy sources are identified", "Affected people have been told", "Each worker has their own lock and tag on", "Stored energy is released", "Zero energy has been verified by test"],
  },
];

export const PERMIT_TYPES = PERMIT_FORMS.map((f) => f.type);

/** Form templates: edited in Settings like checklists, but filled in on their own pages. */
export const FORM_TEMPLATES: InspectionTemplate[] = [
  { ...base, evidenceRequirement: "disabled", id: "t_ptp", kind: "ptp", name: "Daily Pre-Task Plan", description: "Confirmed with the crew before work starts. Everyone signs.", cadence: "daily", checklist: items(ptp) },
  ...PERMIT_FORMS.map((f): InspectionTemplate => ({
    ...base,
    evidenceRequirement: "disabled",
    id: `t_permit_${f.type.toLowerCase().replace(/ /g, "_")}`,
    kind: "permit",
    permitType: f.type,
    name: `${f.type} Permit`,
    description: f.description,
    cadence: "as_needed",
    fields: f.fields,
    checklist: items([precautions("Precautions", f.category, f.ref, f.rows)]),
  })),
];
