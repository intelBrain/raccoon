const BASES = [
  "Python", "JavaScript", "TypeScript", "Java", "C#", "C++", "Go", "Rust", "PHP", "Ruby", "Swift", "Kotlin", "SQL", "R", "MATLAB", "Scala", "Dart", "Perl", "Bash", "PowerShell",
  "React", "Next.js", "Vue", "Angular", "Svelte", "Node.js", "Django", "Flask", "FastAPI", "Spring Boot", "Laravel", "Ruby on Rails", ".NET", "ASP.NET", "Express", "NestJS", "React Native", "Flutter", "Android", "iOS",
  "PostgreSQL", "MySQL", "SQL Server", "MongoDB", "Redis", "Elasticsearch", "Snowflake", "BigQuery", "Oracle Database", "SQLite", "DynamoDB", "Cassandra", "Neo4j", "Supabase", "Firebase",
  "AWS", "Azure", "Google Cloud", "Docker", "Kubernetes", "Terraform", "Linux", "CI/CD", "Git", "GitHub Actions", "Jenkins", "Nginx", "Cloudflare", "Serverless", "Microservices",
  "HTML", "CSS", "Tailwind CSS", "Figma", "Adobe Photoshop", "Adobe Illustrator", "Adobe XD", "Sketch", "UI design", "UX research", "Wireframing", "Prototyping", "Design systems", "Accessibility", "Brand design", "Motion design", "Illustration", "Typography",
  "Excel", "Power BI", "Tableau", "Looker", "Google Analytics", "SEO", "SEM", "Content marketing", "Email marketing", "Social media marketing", "Copywriting", "Brand strategy", "Market research", "CRM", "Salesforce", "HubSpot", "Lead generation", "Account management", "Negotiation", "Sales operations",
  "Bookkeeping", "Financial reporting", "Financial modeling", "Budgeting", "Forecasting", "Accounts payable", "Accounts receivable", "Payroll", "Tax preparation", "Audit", "IFRS", "GAAP", "QuickBooks", "Xero", "SAP", "Cost accounting", "Treasury", "Credit analysis", "Risk management", "Investment analysis",
  "Economics", "Microeconomics", "Macroeconomics", "Econometrics", "Development economics", "Labor economics", "International economics", "Public economics", "Behavioral economics", "Economic policy", "Applied economics",
  "Recruiting", "Talent sourcing", "Onboarding", "Performance management", "Employee relations", "Compensation", "Benefits administration", "Learning and development", "HR information systems", "Workforce planning", "Labor law", "Diversity and inclusion", "Coaching", "Facilitation", "Conflict resolution",
  "Nursing", "Patient care", "Clinical research", "Pharmacy", "Public health", "Medical coding", "Health informatics", "Care coordination", "Emergency care", "Physiotherapy", "Mental health support", "Nutrition", "Laboratory science", "Radiology", "Infection control", "Medical writing", "Epidemiology", "Health and safety",
  "Contract drafting", "Contract review", "Legal research", "Compliance", "Data protection", "GDPR", "AML compliance", "Corporate governance", "Intellectual property", "Employment law", "Regulatory affairs", "Policy writing",
  "Project management", "Agile", "Scrum", "Kanban", "PMP", "Stakeholder management", "Product management", "Roadmapping", "Requirements gathering", "Business analysis", "Process improvement", "Change management", "OKRs", "Program management",
  "Customer support", "Customer success", "Technical support", "Help desk", "Call handling", "Complaint resolution", "Knowledge bases", "Zendesk", "Service design", "Community management",
  "Data analysis", "Data engineering", "Machine learning", "Deep learning", "Statistics", "A/B testing", "ETL", "dbt", "Apache Spark", "Pandas", "Data visualization", "Data modeling", "Feature engineering", "MLOps", "NLP", "Computer vision",
  "Cybersecurity", "Network security", "Penetration testing", "SOC analysis", "Incident response", "IAM", "SIEM", "Cloud security", "Application security", "Vulnerability management", "Security awareness", "Zero trust",
  "Welding", "Electrical installation", "Plumbing", "Carpentry", "HVAC", "Auto mechanics", "CNC machining", "CAD", "SolidWorks", "AutoCAD", "Civil engineering", "Structural engineering", "Mechanical engineering", "Electrical engineering", "Quality control", "Lean manufacturing", "Six Sigma", "Inventory control", "Procurement", "Supply chain",
  "Logistics", "Fleet management", "Warehouse operations", "Last-mile delivery", "Import and export", "Customs documentation", "Route planning", "Forklift operation",
  "Cooking", "Baking", "Food safety", "Menu planning", "Hospitality", "Front office", "Housekeeping", "Event planning", "Tour guiding", "Bartending",
  "Teaching", "Curriculum design", "Instructional design", "Classroom management", "Tutoring", "Special education", "E-learning", "Assessment design",
  "English", "French", "Spanish", "Arabic", "Swahili", "Portuguese", "German", "Mandarin", "Hindi", "Translation", "Interpretation", "Technical writing", "Editing", "Grant writing", "Journalism", "Video editing", "Photography", "Podcast production", "Public speaking", "Presentation design",
  "Agriculture", "Agronomy", "Irrigation", "Livestock care", "Crop protection", "Soil science", "Sustainable farming", "Environmental assessment", "GIS", "Renewable energy", "Solar installation", "Waste management",
  "Graphic design", "Packaging design", "3D modeling", "Blender", "Unity", "Unreal Engine", "Game design", "Sound design", "Animation",
  "Accounting software", "ERP", "NetSuite", "Microsoft 365", "Google Workspace", "Notion", "Jira", "Confluence", "Slack administration", "IT support", "Windows administration", "macOS support", "Networking", "TCP/IP", "DNS", "Virtualization",
  "Blockchain", "Solidity", "Smart contracts", "Payments integration", "Stripe", "Paystack", "Mobile money", "API design", "REST APIs", "GraphQL", "System design", "Code review", "Unit testing", "Test automation", "Playwright", "Cypress", "QA",
  "User interviews", "Journey mapping", "Information architecture", "Usability testing", "Service blueprinting", "Customer interviews", "Pricing strategy", "Partnerships", "Vendor management", "Contract negotiation",
  "First aid", "Occupational safety", "Site supervision", "Quantity surveying", "Construction management", "Surveying", "Architecture drafting", "Interior design", "Landscape design",
  "Social work", "Counseling", "Case management", "Community outreach", "Fundraising", "NGO program management", "Monitoring and evaluation", "Proposal writing",
  "Retail operations", "Merchandising", "Visual merchandising", "Store management", "Cash handling", "Inventory planning", "Demand forecasting", "E-commerce", "Shopify", "Amazon selling", "Product listing", "Conversion optimization",
] as const;

const QUALIFIERS = ["analysis", "architecture", "audit", "automation", "implementation", "operations", "strategy", "training"] as const;

const SETTINGS = [
  "startups", "enterprises", "small businesses", "public sector", "nonprofits", "hospitals", "clinics", "schools", "universities", "banks",
  "insurance", "fintech", "retail", "e-commerce", "logistics", "manufacturing", "construction", "energy", "agriculture", "hospitality",
  "media", "telecommunications", "software companies", "consulting", "legal practices", "accounting firms", "government agencies", "NGOs", "research labs", "agencies",
  "remote teams", "hybrid teams", "customer support", "field operations", "shared services", "product teams", "data teams", "security teams", "finance teams", "people teams",
  "Kenya", "Nigeria", "South Africa", "Ghana", "Uganda", "Tanzania", "Rwanda", "Ethiopia", "Egypt", "Morocco",
  "United Kingdom", "United States", "Canada", "Germany", "France", "Netherlands", "United Arab Emirates", "India", "Singapore", "Australia",
  "healthcare", "education", "financial services", "consumer goods", "industrial goods", "transport", "real estate", "mining", "oil and gas", "utilities",
  "marketplaces", "SaaS", "mobile apps", "internal tools", "public websites", "payments", "lending", "insurance products", "supply chains", "warehouses",
  "restaurants", "hotels", "events", "farms", "clinics networks", "call centers", "studios", "newsrooms", "classrooms", "workshops",
  "audit engagements", "implementation projects", "migration projects", "support desks", "onboarding programs", "training programs", "compliance programs", "research projects", "field studies", "pilot programs",
] as const;

const CONTEXT_SCOPES = ["teams", "programs", "operations", "services", "products"] as const;

function uniqueList(values: readonly string[], target: number) {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    const name = value.replace(/\s+/g, " ").trim();
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
    if (out.length === target) return out;
  }
  throw new Error(`The skill catalog needs ${target} names and has ${out.length}.`);
}

function coreNames() {
  const names: string[] = [...BASES];
  for (const qualifier of QUALIFIERS) {
    for (const base of BASES) names.push(`${base} ${qualifier}`);
  }
  return uniqueList(names, 2000);
}

function contextNames() {
  const names: string[] = [...SETTINGS];
  for (const scope of CONTEXT_SCOPES) {
    for (const setting of SETTINGS) names.push(`${setting} ${scope}`);
  }
  return uniqueList(names, 499);
}

export const SKILL_CORES = coreNames();
export const SKILL_CONTEXTS = contextNames();
export const SKILL_CATALOG_SIZE = SKILL_CORES.length * (SKILL_CONTEXTS.length + 1);
export const MAX_PROFILE_SKILLS = 20;

const CORE_SET = new Set(SKILL_CORES);
const CONTEXT_SET = new Set(SKILL_CONTEXTS);

export function isCatalogSkill(value: string) {
  const name = value.trim().replace(/\s+/g, " ");
  if (CORE_SET.has(name)) return true;
  const parts = name.split(" · ");
  return parts.length === 2 && CORE_SET.has(parts[0]) && CONTEXT_SET.has(parts[1]);
}

export function searchSkills(query: string, limit = 24) {
  const q = query.trim().toLowerCase();
  const size = Math.min(Math.max(limit, 1), 40);
  if (q.length < 2) return SKILL_CORES.slice(0, size);
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (name: string) => {
    if (seen.has(name) || out.length >= size) return;
    seen.add(name);
    out.push(name);
  };
  const cores = SKILL_CORES.filter((skill) => skill.toLowerCase().includes(q));
  const contexts = SKILL_CONTEXTS.filter((skill) => skill.toLowerCase().includes(q));
  for (const core of cores) add(core);
  for (const core of cores.slice(0, 8)) {
    for (const context of SKILL_CONTEXTS.slice(0, 3)) add(`${core} · ${context}`);
  }
  for (const context of contexts.slice(0, 8)) {
    for (const core of SKILL_CORES.slice(0, 4)) add(`${core} · ${context}`);
  }
  return out;
}

export function parseChosenSkills(values: unknown[], existing: string[] = []) {
  const already = new Set(existing.map((skill) => skill.trim().toLowerCase()).filter(Boolean));
  const chosen: string[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    if (typeof value !== "string") throw new Error("Choose a skill from the list.");
    const name = value.trim().replace(/\s+/g, " ");
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    if (!isCatalogSkill(name) && !already.has(key)) throw new Error("Choose a skill from the list.");
    seen.add(key);
    chosen.push(name);
  }
  if (chosen.length > MAX_PROFILE_SKILLS) throw new Error("Choose at most 20 skills.");
  return chosen;
}
