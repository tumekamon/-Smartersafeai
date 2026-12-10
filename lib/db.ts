import { buildSeed, type Store } from "@/lib/seed";
import { effectiveCertifications } from "@/lib/certifications";
import type { RoleLayout } from "@/lib/home-layout";
import type {
  Asset,
  Certification,
  CheckIn,
  CheckInStatus,
  DailyReport,
  ChecklistItem,
  ChecklistResponse,
  Company,
  CorrectiveAction,
  CorrectiveActionStatus,
  DisciplinaryAction,
  EvidenceRequirement,
  ExtraPermission,
  Evidence,
  Finding,
  GcNotice,
  HazardProfile,
  Incident,
  IncidentField,
  IncidentInvestigation,
  IncidentStatus,
  Inspection,
  InspectionTemplate,
  Permit,
  PpeItem,
  PermitType,
  PreTaskPlan,
  SignOff,
  Attachment,
  Project,
  ReviewerDecision,
  RiskLevel,
  SiteLocation,
  User,
  UserRole,
} from "@/lib/types";

/**
 * The data layer. It runs in the browser: the whole database is this one `store`
 * object, loaded from and saved to the device's localStorage by lib/local-db.ts, so
 * every account on one device sees the same data and it survives reloads and
 * restarts. Every read and write still goes through the functions below, so a real
 * backend (e.g. Postgres) can replace this file later without touching the screens.
 */

export let store: Store = emptyStore();

export function emptyStore(): Store {
  return {
    companies: [], users: [], projects: [], templates: [], inspections: [], findings: [],
    correctiveActions: [], certifications: [], permits: [], ppeItems: [], assets: [], gcNotices: [],
    incidents: [], checkIns: [], dailyReports: [], preTaskPlans: [], disciplinaryActions: [], inboxSeen: {}, outboxReceipts: {},
    credentials: {}, workingSiteByUser: {},
  };
}

/** A fresh copy of the demo data, dated from now. */
export function seedStore(): Store {
  return { ...buildSeed(new Date()), credentials: {}, workingSiteByUser: {} };
}

/** Swaps in a loaded (or freshly seeded) database. Only lib/local-db.ts calls this. */
export function installStore(next: Store) {
  store = next;
}

function nextId(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

const newestFirst = <T extends { [k: string]: unknown }>(items: T[], key: keyof T) =>
  [...items].sort((a, b) => String(b[key]).localeCompare(String(a[key])));

/**
 * Every list query below is scoped to a companyId so one tenant never sees another
 * tenant's data. Projects and users carry companyId directly; everything else
 * (inspections, findings, corrective actions, permits, GC notices, assets) keys
 * off projectId, and certifications key off userId, so we resolve through those.
 */
function projectIdsForCompany(companyId: string): Set<string> {
  return new Set(store.projects.filter((p) => p.companyId === companyId).map((p) => p.id));
}

function userIdsForCompany(companyId: string): Set<string> {
  return new Set(store.users.filter((u) => u.companyId === companyId).map((u) => u.id));
}

// --- Users / Companies ---

export function getUser(id: string): User | undefined {
  return store.users.find((u) => u.id === id);
}

export function getCompany(id: string): Company | undefined {
  return store.companies.find((c) => c.id === id);
}

export function listCompanies(): Company[] {
  return store.companies;
}

export function updateCompanyBranding(
  id: string,
  input: { name?: string; primaryColor?: string; heroImage?: string }
): Company | undefined {
  const company = getCompany(id);
  if (!company) return undefined;
  if (input.name?.trim()) company.name = input.name.trim();
  if (input.primaryColor) company.primaryColor = input.primaryColor;
  if (input.heroImage) company.heroImage = input.heroImage;
  return company;
}

export function setRoleLayout(companyId: string, role: UserRole, layout: RoleLayout): Company | undefined {
  const company = getCompany(companyId);
  if (!company) return undefined;
  company.roleLayouts = { ...company.roleLayouts, [role]: layout };
  return company;
}

export function addIncidentField(companyId: string, field: Omit<IncidentField, "id">): Company | undefined {
  const company = getCompany(companyId);
  if (!company) return undefined;
  company.incidentFields = [...(company.incidentFields ?? []), { ...field, id: nextId("if") }];
  return company;
}

export function removeIncidentField(companyId: string, fieldId: string): Company | undefined {
  const company = getCompany(companyId);
  if (!company) return undefined;
  company.incidentFields = (company.incidentFields ?? []).filter((f) => f.id !== fieldId);
  return company;
}

export function moveIncidentField(companyId: string, fieldId: string, delta: -1 | 1): Company | undefined {
  const company = getCompany(companyId);
  const fields = [...(company?.incidentFields ?? [])];
  const i = fields.findIndex((f) => f.id === fieldId);
  const j = i + delta;
  if (!company || i < 0 || j < 0 || j >= fields.length) return company;
  [fields[i], fields[j]] = [fields[j], fields[i]];
  company.incidentFields = fields;
  return company;
}

export function setAllowPersonalTiles(companyId: string, allow: boolean): Company | undefined {
  const company = getCompany(companyId);
  if (!company) return undefined;
  company.allowPersonalTiles = allow;
  return company;
}

export function addHazardCategory(companyId: string, name: string): Company | undefined {
  const company = getCompany(companyId);
  if (!company) return undefined;
  const trimmed = name.trim();
  if (trimmed && !company.hazardCategories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
    company.hazardCategories.push(trimmed);
  }
  return company;
}

export function removeHazardCategory(companyId: string, name: string): boolean {
  const company = getCompany(companyId);
  if (!company) return false;
  const inUse = store.templates.some(
    (t) => t.companyId === companyId && t.checklist.some((c) => c.hazard.category === name)
  );
  if (inUse) return false;
  company.hazardCategories = company.hazardCategories.filter((c) => c !== name);
  return true;
}

export function listUsers(companyId: string): User[] {
  return store.users.filter((u) => u.companyId === companyId);
}

export function findUserByEmail(email: string): User | undefined {
  return store.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
}

export function createUser(input: {
  companyId: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  title: string;
  readOnly?: boolean;
}): User {
  const user: User = {
    id: nextId("u"),
    companyId: input.companyId,
    firstName: input.firstName,
    lastName: input.lastName,
    email: input.email,
    role: input.role,
    title: input.title,
    active: true,
    readOnly: input.readOnly || undefined,
  };
  store.users.push(user);
  return user;
}

export function updateUser(
  id: string,
  input: {
    firstName?: string;
    lastName?: string;
    role?: UserRole;
    title?: string;
    phone?: string;
    active?: boolean;
    readOnly?: boolean;
    dashboardTiles?: string[];
    extraPermissions?: ExtraPermission[];
  }
): User | undefined {
  const user = getUser(id);
  if (!user) return undefined;
  if (input.firstName?.trim()) user.firstName = input.firstName.trim();
  if (input.lastName?.trim()) user.lastName = input.lastName.trim();
  if (input.role) user.role = input.role;
  if (input.title?.trim()) user.title = input.title.trim();
  if (input.phone !== undefined) user.phone = input.phone.trim() || undefined;
  if (input.active !== undefined) user.active = input.active;
  if (input.readOnly !== undefined) user.readOnly = input.readOnly || undefined;
  if (input.dashboardTiles !== undefined) user.dashboardTiles = input.dashboardTiles;
  if (input.extraPermissions !== undefined) user.extraPermissions = input.extraPermissions;
  return user;
}

// --- Projects ---

export function listProjects(companyId: string): Project[] {
  return store.projects.filter((p) => p.companyId === companyId);
}

export function getProject(id: string): Project | undefined {
  return store.projects.find((p) => p.id === id);
}

export function createProject(input: {
  companyId: string;
  name: string;
  shortName: string;
  projectNumber: string;
  location: string;
  client: string;
  startDate: string;
  levels: string[];
  zones: string[];
  headcount: number;
}): Project {
  const project: Project = {
    id: nextId("p"),
    companyId: input.companyId,
    name: input.name,
    shortName: input.shortName,
    projectNumber: input.projectNumber,
    location: input.location,
    client: input.client,
    startDate: input.startDate,
    status: "active",
    percentComplete: 0,
    headcount: input.headcount,
    levels: input.levels,
    zones: input.zones,
    crewIds: [],
  };
  store.projects.push(project);
  return project;
}

export function updateProject(
  id: string,
  input: Partial<Pick<Project, "name" | "shortName" | "location" | "client" | "status" | "percentComplete" | "headcount" | "geofence">>
): Project | undefined {
  const project = getProject(id);
  if (!project) return undefined;
  Object.assign(project, input);
  return project;
}

export function addCrewMember(projectId: string, userId: string): Project | undefined {
  const project = getProject(projectId);
  if (!project) return undefined;
  if (!project.crewIds.includes(userId)) project.crewIds.push(userId);
  return project;
}

export function removeCrewMember(projectId: string, userId: string): Project | undefined {
  const project = getProject(projectId);
  if (!project) return undefined;
  project.crewIds = project.crewIds.filter((id) => id !== userId);
  return project;
}

// --- Templates ---

export function listTemplates(companyId: string, opts: { includeSystem?: boolean; includeForms?: boolean } = {}): InspectionTemplate[] {
  return store.templates.filter((t) => t.companyId === companyId && (opts.includeSystem || !t.system) && (opts.includeForms || !t.kind));
}

/** The company's pre-task plan template, or its template for one type of permit. */
export function formTemplate(companyId: string, kind: "ptp" | "permit", permitType?: PermitType): InspectionTemplate | undefined {
  return store.templates.find((t) => t.companyId === companyId && t.kind === kind && t.permitType === permitType);
}

/** The built-in template quick hazard reports are filed under, created on first use. */
export function ensureHazardReportTemplate(companyId: string): InspectionTemplate {
  const existing = store.templates.find((t) => t.companyId === companyId && t.system && t.name === "Hazard report");
  if (existing) return existing;
  const template: InspectionTemplate = {
    id: nextId("t"),
    companyId,
    name: "Hazard report",
    evidenceRequirement: "optional",
    aiAnalysisEnabled: false,
    checklist: [],
    system: true,
  };
  store.templates.push(template);
  return template;
}

export function getTemplate(id: string): InspectionTemplate | undefined {
  return store.templates.find((t) => t.id === id);
}

export function createTemplate(input: {
  companyId: string;
  name: string;
  evidenceRequirement: EvidenceRequirement;
  aiAnalysisEnabled: boolean;
}): InspectionTemplate {
  const template: InspectionTemplate = {
    id: nextId("t"),
    companyId: input.companyId,
    name: input.name,
    evidenceRequirement: input.evidenceRequirement,
    aiAnalysisEnabled: input.aiAnalysisEnabled,
    checklist: [],
  };
  store.templates.push(template);
  return template;
}

export function updateTemplate(
  id: string,
  input: { name?: string; evidenceRequirement?: EvidenceRequirement; aiAnalysisEnabled?: boolean }
): InspectionTemplate | undefined {
  const template = getTemplate(id);
  if (!template) return undefined;
  if (input.name?.trim()) template.name = input.name.trim();
  if (input.evidenceRequirement) template.evidenceRequirement = input.evidenceRequirement;
  if (input.aiAnalysisEnabled !== undefined) template.aiAnalysisEnabled = input.aiAnalysisEnabled;
  return template;
}

/** Returns false without deleting if any inspection already references this template. */
export function deleteTemplate(id: string): boolean {
  const inUse = store.inspections.some((i) => i.templateId === id);
  if (inUse) return false;
  store.templates = store.templates.filter((t) => t.id !== id);
  return true;
}

export function addChecklistItem(
  templateId: string,
  input: { label: string; hazard: HazardProfile }
): ChecklistItem | undefined {
  const template = getTemplate(templateId);
  if (!template) return undefined;
  const item: ChecklistItem = { id: nextId("c"), label: input.label, hazard: input.hazard };
  template.checklist.push(item);
  return item;
}

export function updateChecklistItem(
  templateId: string,
  itemId: string,
  input: { label: string; hazard: HazardProfile }
): ChecklistItem | undefined {
  const template = getTemplate(templateId);
  const item = template?.checklist.find((c) => c.id === itemId);
  if (!item) return undefined;
  item.label = input.label;
  item.hazard = input.hazard;
  return item;
}

/** Returns false without removing if any inspection response already references this item. */
export function removeChecklistItem(templateId: string, itemId: string): boolean {
  const inUse = store.inspections.some(
    (i) => i.templateId === templateId && i.responses.some((r) => r.itemId === itemId)
  );
  if (inUse) return false;
  const template = getTemplate(templateId);
  if (!template) return false;
  template.checklist = template.checklist.filter((c) => c.id !== itemId);
  return true;
}

// --- Inspections ---

export function listInspections(companyId: string): Inspection[] {
  const ids = projectIdsForCompany(companyId);
  return newestFirst(store.inspections.filter((i) => ids.has(i.projectId)), "submittedAt");
}

export function listInspectionsForProject(projectId: string): Inspection[] {
  return newestFirst(store.inspections.filter((i) => i.projectId === projectId), "submittedAt");
}

export function getInspection(id: string): Inspection | undefined {
  return store.inspections.find((i) => i.id === id);
}

export function createInspection(input: {
  projectId: string;
  templateId: string;
  inspectorId: string;
  location: SiteLocation;
  responses: ChecklistResponse[];
  evidence: Evidence[];
  details?: Record<string, string>;
  assetTag?: string;
  comment?: string;
  signoffs?: SignOff[];
  paper?: Inspection["paper"];
}): Inspection {
  const now = new Date();
  const inspection: Inspection = {
    id: nextId("i"),
    projectId: input.projectId,
    templateId: input.templateId,
    inspectorId: input.inspectorId,
    location: input.location,
    date: input.paper?.doneOn ?? now.toISOString().slice(0, 10),
    submittedAt: now.toISOString(),
    status: "submitted",
    responses: input.responses,
    evidence: input.evidence,
    details: input.details,
    assetTag: input.assetTag,
    comment: input.comment,
    signoffs: input.signoffs,
    paper: input.paper,
    findingIds: [],
  };
  store.inspections.push(inspection);
  return inspection;
}

export function addFindingToInspection(inspectionId: string, finding: Finding) {
  const inspection = getInspection(inspectionId);
  if (!inspection) return;
  store.findings.push(finding);
  inspection.findingIds.push(finding.id);
}

export function acknowledgeInspection(inspectionId: string, userId: string) {
  const inspection = getInspection(inspectionId);
  if (!inspection || inspection.acknowledgedById) return;
  inspection.acknowledgedById = userId;
  inspection.acknowledgedAt = new Date().toISOString();
}

export function markInspectionReviewed(inspectionId: string) {
  const inspection = getInspection(inspectionId);
  if (!inspection) return;
  inspection.status = "reviewed";
}

// --- Findings ---

export function listFindings(companyId: string): Finding[] {
  const ids = projectIdsForCompany(companyId);
  return newestFirst(store.findings.filter((f) => ids.has(f.projectId)), "createdAt");
}

export function getFinding(id: string): Finding | undefined {
  return store.findings.find((f) => f.id === id);
}

export function listFindingsForInspection(inspectionId: string): Finding[] {
  return store.findings.filter((f) => f.inspectionId === inspectionId);
}

export function reviewFinding(
  findingId: string,
  input: {
    decision: ReviewerDecision;
    reviewerId: string;
    overrideReason?: string;
    riskLevel?: RiskLevel;
  }
): Finding | undefined {
  const finding = getFinding(findingId);
  if (!finding) return undefined;
  finding.reviewerDecision = input.decision;
  finding.reviewerId = input.reviewerId;
  finding.reviewedAt = new Date().toISOString();
  finding.overrideReason = input.overrideReason;
  if (input.riskLevel) finding.riskLevel = input.riskLevel;

  const allReviewed = listFindingsForInspection(finding.inspectionId).every(
    (f) => f.reviewerDecision !== "pending"
  );
  if (allReviewed) {
    markInspectionReviewed(finding.inspectionId);
  }

  return finding;
}

export function attachCorrectiveActionToFinding(findingId: string, correctiveActionId: string) {
  const finding = getFinding(findingId);
  if (!finding) return;
  finding.correctiveActionId = correctiveActionId;
}

// --- Corrective Actions ---

export function listCorrectiveActions(companyId: string): CorrectiveAction[] {
  const ids = projectIdsForCompany(companyId);
  return newestFirst(store.correctiveActions.filter((c) => ids.has(c.projectId)), "createdAt");
}

export function listCorrectiveActionsForProject(projectId: string): CorrectiveAction[] {
  return newestFirst(store.correctiveActions.filter((c) => c.projectId === projectId), "createdAt");
}

export function getCorrectiveAction(id: string): CorrectiveAction | undefined {
  return store.correctiveActions.find((c) => c.id === id);
}

export function createCorrectiveAction(input: {
  projectId: string;
  source: CorrectiveAction["source"];
  findingId?: string;
  incidentId?: string;
  category: CorrectiveAction["category"];
  priority: RiskLevel;
  location?: SiteLocation;
  description: string;
  assignedToId: string;
  assignedById?: string;
  dueDate: string;
  /** Exact due time when a fix window (2h/5h/24h/7d) was picked. */
  dueAt?: string;
}): CorrectiveAction {
  const action: CorrectiveAction = {
    id: nextId("ca"),
    projectId: input.projectId,
    source: input.source,
    findingId: input.findingId,
    incidentId: input.incidentId,
    category: input.category,
    priority: input.priority,
    location: input.location,
    description: input.description,
    assignedToId: input.assignedToId,
    assignedById: input.assignedById,
    dueDate: input.dueDate,
    dueAt: input.dueAt,
    status: "open",
    createdAt: new Date().toISOString(),
  };
  store.correctiveActions.push(action);
  if (input.findingId) {
    attachCorrectiveActionToFinding(input.findingId, action.id);
  }
  if (input.incidentId) {
    const incident = getIncident(input.incidentId);
    if (incident) incident.correctiveActionId = action.id;
  }
  return action;
}

export function updateCorrectiveActionStatus(
  id: string,
  status: CorrectiveActionStatus
): CorrectiveAction | undefined {
  const action = getCorrectiveAction(id);
  if (!action) return undefined;
  action.status = status;
  const now = new Date().toISOString();
  if (status === "completed") action.completedAt = now;
  if (status === "verified") action.verifiedAt = now;
  if (status === "closed") action.closedAt = now;
  return action;
}

/** The assignee's "it's fixed", with the photo and note that prove it. */
export function completeCorrectiveAction(
  id: string,
  input: { byId: string; photo?: Evidence; note?: string }
): CorrectiveAction | undefined {
  const action = updateCorrectiveActionStatus(id, "completed");
  if (!action) return undefined;
  action.completedById = input.byId;
  action.completionPhoto = input.photo;
  action.completionNote = input.note;
  action.sentBack = undefined;
  return action;
}

/** A checker isn't satisfied: back to open, with the reason for the assignee. */
export function sendBackCorrectiveAction(id: string, input: { byId: string; note: string }): CorrectiveAction | undefined {
  const action = getCorrectiveAction(id);
  if (!action) return undefined;
  action.status = "open";
  action.completedAt = undefined;
  action.sentBack = { note: input.note, byId: input.byId, at: new Date().toISOString() };
  return action;
}

// --- Compliance ---

/**
 * The certifications that count: verified, one per person and type (the longest
 * running). Uploads waiting for review or turned down are left out.
 */
export function listCertifications(companyId: string): Certification[] {
  return effectiveCertifications(listCertificationRecords(companyId));
}

/** Every record, including uploads pending review and rejected ones. */
export function listCertificationRecords(companyId: string, filter: { userId?: string } = {}): Certification[] {
  const ids = userIdsForCompany(companyId);
  return store.certifications.filter((c) => ids.has(c.userId) && (!filter.userId || c.userId === filter.userId));
}

export function getCertification(id: string): Certification | undefined {
  return store.certifications.find((c) => c.id === id);
}

export function reviewCertification(
  id: string,
  input: { review: "verified" | "rejected"; reviewedById: string; reviewNote?: string }
): Certification | undefined {
  const cert = getCertification(id);
  if (!cert) return undefined;
  cert.review = input.review;
  cert.reviewedById = input.reviewedById;
  cert.reviewedAt = new Date().toISOString();
  cert.reviewNote = input.reviewNote;
  return cert;
}

export function deleteCertification(id: string): boolean {
  const i = store.certifications.findIndex((c) => c.id === id);
  if (i === -1) return false;
  store.certifications.splice(i, 1);
  return true;
}

export function listPermits(companyId: string): Permit[] {
  const ids = projectIdsForCompany(companyId);
  return newestFirst(store.permits.filter((p) => ids.has(p.projectId)), "startsAt");
}

export function listPpeItems(companyId: string): PpeItem[] {
  return store.ppeItems.filter((i) => i.companyId === companyId);
}

export function listAssets(companyId: string): Asset[] {
  const ids = projectIdsForCompany(companyId);
  return store.assets.filter((a) => ids.has(a.projectId));
}

export function listGcNotices(companyId: string): GcNotice[] {
  const ids = projectIdsForCompany(companyId);
  return newestFirst(store.gcNotices.filter((g) => ids.has(g.projectId)), "raisedAt");
}

export function createCertification(input: Omit<Certification, "id">): Certification {
  const cert: Certification = { id: nextId("crt"), ...input };
  store.certifications.push(cert);
  return cert;
}

export function createPermit(input: Omit<Permit, "id">): Permit {
  const permit: Permit = { id: nextId("prm"), ...input };
  store.permits.push(permit);
  return permit;
}

export function getPermit(id: string): Permit | undefined {
  return store.permits.find((p) => p.id === id);
}

export function closePermit(id: string, input: { closedById: string; closeNote?: string }): Permit | undefined {
  const permit = getPermit(id);
  if (!permit || permit.closedAt) return permit;
  permit.closedAt = new Date().toISOString();
  permit.closedById = input.closedById;
  permit.closeNote = input.closeNote;
  return permit;
}

// --- Pre-task plans ---

export function listPreTaskPlans(companyId: string): PreTaskPlan[] {
  return newestFirst(store.preTaskPlans.filter((p) => p.companyId === companyId), "createdAt");
}

export function getPreTaskPlan(id: string): PreTaskPlan | undefined {
  return store.preTaskPlans.find((p) => p.id === id);
}

export function createPreTaskPlan(input: Omit<PreTaskPlan, "id" | "createdAt" | "status">): PreTaskPlan {
  const plan: PreTaskPlan = { id: nextId("ptp"), createdAt: new Date().toISOString(), status: "signing", ...input };
  store.preTaskPlans.push(plan);
  return plan;
}

export function submitPreTaskPlan(id: string) {
  const plan = getPreTaskPlan(id);
  if (!plan || plan.status !== "signing") return;
  plan.status = "submitted";
  plan.submittedAt = new Date().toISOString();
}

export function reviewPreTaskPlan(id: string, input: { reviewedById: string; reviewNote?: string }) {
  const plan = getPreTaskPlan(id);
  if (!plan || plan.status !== "submitted") return;
  plan.status = "reviewed";
  plan.reviewedById = input.reviewedById;
  plan.reviewedAt = new Date().toISOString();
  plan.reviewNote = input.reviewNote;
}

// --- Disciplinary actions ---

export function listDisciplinaryActions(companyId: string): DisciplinaryAction[] {
  return newestFirst(store.disciplinaryActions.filter((d) => d.companyId === companyId), "issuedAt");
}

export function getDisciplinaryAction(id: string): DisciplinaryAction | undefined {
  return store.disciplinaryActions.find((d) => d.id === id);
}

export function createDisciplinaryAction(input: Omit<DisciplinaryAction, "id" | "issuedAt">): DisciplinaryAction {
  const action: DisciplinaryAction = { id: nextId("da"), issuedAt: new Date().toISOString(), ...input };
  store.disciplinaryActions.push(action);
  return action;
}

export function acknowledgeDisciplinaryAction(
  id: string,
  input: Pick<DisciplinaryAction, "signature" | "witnessedById" | "refusedToSign" | "employeeComment">
) {
  const action = getDisciplinaryAction(id);
  if (!action || action.acknowledgedAt) return;
  Object.assign(action, input, { acknowledgedAt: new Date().toISOString() });
}

export function createPpeItem(input: Omit<PpeItem, "id">): PpeItem {
  const item: PpeItem = { id: nextId("ppe"), ...input };
  store.ppeItems.push(item);
  return item;
}

export function createAsset(input: Omit<Asset, "id">): Asset {
  const asset: Asset = { id: nextId("ast"), ...input };
  store.assets.push(asset);
  return asset;
}

export function createGcNotice(input: Omit<GcNotice, "id" | "raisedAt">): GcNotice {
  const notice: GcNotice = { id: nextId("gcn"), raisedAt: new Date().toISOString(), ...input };
  store.gcNotices.push(notice);
  return notice;
}

// --- Incidents ---

export function listIncidents(companyId: string): Incident[] {
  const ids = projectIdsForCompany(companyId);
  return newestFirst(store.incidents.filter((i) => ids.has(i.projectId)), "reportedAt");
}

export function getIncident(id: string): Incident | undefined {
  return store.incidents.find((i) => i.id === id);
}

export function createIncident(input: {
  projectId: string;
  type: Incident["type"];
  description: string;
  location: SiteLocation;
  involvedUserIds: string[];
  immediateAction: string;
  oshaRecordable: boolean;
  lostTimeDays: number;
  reportedById: string;
  occurredAt?: string;
  customAnswers?: Record<string, string>;
  reportKind?: Incident["reportKind"];
  obNumber?: string;
  witnesses?: Incident["witnesses"];
  documents?: Attachment[];
}): Incident {
  const incident: Incident = {
    id: nextId("inc"),
    projectId: input.projectId,
    type: input.type,
    description: input.description,
    location: input.location,
    involvedUserIds: input.involvedUserIds,
    immediateAction: input.immediateAction,
    oshaRecordable: input.oshaRecordable,
    lostTimeDays: input.lostTimeDays,
    status: "open",
    reportedById: input.reportedById,
    reportedAt: new Date().toISOString(),
    occurredAt: input.occurredAt,
    customAnswers: input.customAnswers,
    reportKind: input.reportKind,
    obNumber: input.obNumber,
    witnesses: input.witnesses,
    documents: input.documents,
  };
  store.incidents.push(incident);
  return incident;
}

export function addIncidentDocuments(id: string, documents: Attachment[]) {
  const incident = getIncident(id);
  if (incident) incident.documents = [...(incident.documents ?? []), ...documents];
}

export function removeIncidentDocument(id: string, documentId: string) {
  const incident = getIncident(id);
  if (incident) incident.documents = (incident.documents ?? []).filter((d) => d.id !== documentId);
}

export function updateIncidentStatus(id: string, status: IncidentStatus): Incident | undefined {
  const incident = getIncident(id);
  if (!incident) return undefined;
  incident.status = status;
  if (status === "closed") incident.closedAt = new Date().toISOString();
  return incident;
}

/** Saves (or replaces) the investigation; an open incident moves to "investigating". */
export function recordIncidentInvestigation(
  id: string,
  input: Omit<IncidentInvestigation, "recordedAt">
): Incident | undefined {
  const incident = getIncident(id);
  if (!incident) return undefined;
  incident.investigation = { ...input, recordedAt: new Date().toISOString() };
  if (incident.status === "open") incident.status = "investigating";
  return incident;
}

// ── Daily check-ins ──────────────────────────────────────────────────────────
// Read by the worker's own screens and by the supervisor / safety manager review
// screens. See docs/daily-check-in.md for the contract.

/** Check-ins for a company, newest first. Filter by day (YYYY-MM-DD), site, person or status. */
export function listDailyReports(companyId: string, filter: { day?: string; projectId?: string } = {}): DailyReport[] {
  return newestFirst(
    store.dailyReports.filter(
      (r) => r.companyId === companyId && (!filter.day || r.day === filter.day) && (!filter.projectId || r.projectId === filter.projectId)
    ),
    "submittedAt"
  );
}

/** One report per site per day: sending again replaces that day's report. */
export function saveDailyReport(input: Omit<DailyReport, "id">): DailyReport {
  store.dailyReports = store.dailyReports.filter((r) => !(r.projectId === input.projectId && r.day === input.day));
  const report: DailyReport = { id: nextId("dr"), ...input };
  store.dailyReports.push(report);
  return report;
}

export function listCheckIns(
  companyId: string,
  filter: { day?: string; projectId?: string; userId?: string; status?: CheckInStatus } = {}
): CheckIn[] {
  return newestFirst(
    store.checkIns.filter(
      (c) =>
        c.companyId === companyId &&
        (!filter.day || c.day === filter.day) &&
        (!filter.projectId || c.projectId === filter.projectId) &&
        (!filter.userId || c.userId === filter.userId) &&
        (!filter.status || c.status === filter.status)
    ),
    "submittedAt"
  );
}

export function getCheckIn(id: string): CheckIn | undefined {
  return store.checkIns.find((c) => c.id === id);
}

/** The check-in that counts for this person today: the latest one, so a redo after a rejection replaces it. */
export function getCheckInForDay(companyId: string, userId: string, day: string): CheckIn | undefined {
  return listCheckIns(companyId, { userId, day })[0];
}

export function createCheckIn(input: Omit<CheckIn, "id" | "status">): CheckIn {
  const checkIn: CheckIn = { ...input, id: nextId("ci"), status: "pending" };
  store.checkIns.push(checkIn);
  return checkIn;
}

export function reviewCheckIn(
  id: string,
  input: { status: Exclude<CheckInStatus, "pending">; reviewedById: string; reviewNote?: string }
): CheckIn | undefined {
  const checkIn = getCheckIn(id);
  if (!checkIn) return undefined;
  checkIn.status = input.status;
  checkIn.reviewedById = input.reviewedById;
  checkIn.reviewedAt = new Date().toISOString();
  checkIn.reviewNote = input.reviewNote;
  return checkIn;
}

// --- Notifications & offline outbox ---

/** When this person last opened their notifications; undefined if never. */
export function getInboxSeen(userId: string): string | undefined {
  return store.inboxSeen[userId];
}

export function setInboxSeen(userId: string, at: string) {
  store.inboxSeen[userId] = at;
}

/** A report sent from the phone's outbox that was already filed (the phone may resend it). */
export function getOutboxReceipt(userId: string, clientId: string) {
  return store.outboxReceipts[`${userId}:${clientId}`];
}

export function saveOutboxReceipt(userId: string, clientId: string, receipt: { kind: "hazard" | "task"; ref: string; next: string }) {
  store.outboxReceipts[`${userId}:${clientId}`] = { ...receipt, at: new Date().toISOString() };
}
