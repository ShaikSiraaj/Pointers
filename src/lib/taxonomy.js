export const DEFAULT_WEIGHTS = {
  severity: 0.35,
  frequency: 0.2,
  trend: 0.2,
  impact: 0.15,
  actionability: 0.1,
};

export const DEFAULT_THRESHOLDS = { low: 34, medium: 59, high: 79 };

export const RETAIL_DEPARTMENTS = [
  "Store Operations",
  "Supply Chain",
  "Quality Assurance",
  "Customer Support",
  "Finance",
  "Merchandising",
  "Digital and IT",
  "Human Resources",
  "Logistics",
  "Facilities",
  "Safety and Security",
];

export const EDUCATION_DEPARTMENTS = [
  "Academic Department",
  "Head of Department",
  "Examination Cell",
  "Laboratory Administration",
  "IT Department",
  "Library Administration",
  "Hostel Administration",
  "Canteen Management",
  "Student Welfare",
  "Placement Cell",
  "Transport Department",
  "Facilities Management",
  "Authorized Grievance and Safeguarding Team",
];

export const RETAIL_CATEGORIES = [
  { name: "Product Quality", department: "Quality Assurance", min_severity: "Medium", resolution_deadline_hours: 48, subcategories: ["Damaged packaging", "Wrong product", "Quality complaint"] },
  { name: "Product Availability", department: "Merchandising", min_severity: "Medium", resolution_deadline_hours: 72, subcategories: ["Out of stock", "Limited variants"] },
  { name: "Expired Products", department: "Quality Assurance", min_severity: "High", resolution_deadline_hours: 24, subcategories: ["Expired stock", "Near-expiry shelf"] },
  { name: "Pricing Issues", department: "Merchandising", min_severity: "Medium", resolution_deadline_hours: 48, subcategories: ["Price mismatch", "MRP overcharge", "Offer not applied"] },
  { name: "Billing and Payment", department: "Finance", min_severity: "Medium", resolution_deadline_hours: 24, subcategories: ["Billing delay", "Payment failure", "Invoice error"] },
  { name: "Customer Service", department: "Customer Support", min_severity: "Medium", resolution_deadline_hours: 48, subcategories: ["Slow response", "Unhelpful support", "Refund delay"] },
  { name: "Staff Behaviour", department: "Store Operations", min_severity: "Low", resolution_deadline_hours: 72, subcategories: ["Rude staff", "Helpful staff", "Untrained staff"] },
  { name: "Store Cleanliness", department: "Facilities", min_severity: "Medium", resolution_deadline_hours: 24, subcategories: ["Dirty aisles", "Washroom hygiene", "Spill not cleaned"] },
  { name: "Store Infrastructure", department: "Facilities", min_severity: "Medium", resolution_deadline_hours: 72, subcategories: ["AC not working", "Broken trolley", "Lighting"] },
  { name: "Delivery Issues", department: "Logistics", min_severity: "High", resolution_deadline_hours: 24, subcategories: ["Late delivery", "Damaged in transit", "Wrong address"] },
  { name: "Return and Refund", department: "Customer Support", min_severity: "Medium", resolution_deadline_hours: 48, subcategories: ["Refund delay", "Return rejected", "Exchange issue"] },
  { name: "Digital Application Issues", department: "Digital and IT", min_severity: "Medium", resolution_deadline_hours: 48, subcategories: ["App crash", "Login issue", "Payment gateway"] },
  { name: "Inventory Management", department: "Supply Chain", min_severity: "Medium", resolution_deadline_hours: 72, subcategories: ["Stock mismatch", "Replenishment delay"] },
  { name: "Employee Concerns", department: "Human Resources", min_severity: "High", resolution_deadline_hours: 48, subcategories: ["Shift issue", "Workplace concern", "Payroll"] },
  { name: "Safety and Security", department: "Safety and Security", min_severity: "Critical", resolution_deadline_hours: 8, subcategories: ["Unsafe premises", "Theft", "Fire hazard"], sensitive: true },
  { name: "General Suggestions", department: "Store Operations", min_severity: "Low", resolution_deadline_hours: 120, subcategories: ["Improvement idea", "New product request"] },
  { name: "Positive Feedback", department: "Store Operations", min_severity: "Low", resolution_deadline_hours: 120, subcategories: ["Great service", "Good assortment", "Clean store"] },
];

export const EDUCATION_CATEGORIES = [
  { name: "Teaching Quality", department: "Academic Department", min_severity: "Low", resolution_deadline_hours: 120, subcategories: ["Explains well", "Hard to follow", "Outdated methods"] },
  { name: "Faculty Feedback", department: "Head of Department", min_severity: "Medium", resolution_deadline_hours: 72, subcategories: ["Punctuality", "Behaviour", "Availability"] },
  { name: "Curriculum and Syllabus", department: "Academic Department", min_severity: "Medium", resolution_deadline_hours: 120, subcategories: ["Outdated syllabus", "Workload", "Missing topics"] },
  { name: "Examination Issues", department: "Examination Cell", min_severity: "High", resolution_deadline_hours: 48, subcategories: ["Result delay", "Revaluation", "Unfair evaluation"] },
  { name: "Academic Support", department: "Academic Department", min_severity: "Low", resolution_deadline_hours: 120, subcategories: ["Doubt sessions", "Mentoring", "Study material"] },
  { name: "Laboratory Facilities", department: "Laboratory Administration", min_severity: "High", resolution_deadline_hours: 24, subcategories: ["Computers not working", "Equipment shortage", "Lab safety"] },
  { name: "Classroom Infrastructure", department: "Facilities Management", min_severity: "Medium", resolution_deadline_hours: 72, subcategories: ["Projector", "Seating", "Ventilation"] },
  { name: "Library Facilities", department: "Library Administration", min_severity: "Medium", resolution_deadline_hours: 72, subcategories: ["Book shortage", "Timings", "Digital access"] },
  { name: "Internet and Wi-Fi", department: "IT Department", min_severity: "Medium", resolution_deadline_hours: 24, subcategories: ["Slow wifi", "No connectivity", "Login issue"] },
  { name: "Hostel Facilities", department: "Hostel Administration", min_severity: "Medium", resolution_deadline_hours: 48, subcategories: ["Room maintenance", "Water supply", "Cleanliness"] },
  { name: "Food and Canteen", department: "Canteen Management", min_severity: "Medium", resolution_deadline_hours: 24, subcategories: ["Food quality", "Hygiene", "Pricing"] },
  { name: "Transportation", department: "Transport Department", min_severity: "Medium", resolution_deadline_hours: 48, subcategories: ["Bus delay", "Route change", "Safety"] },
  { name: "Administration", department: "Academic Department", min_severity: "Medium", resolution_deadline_hours: 72, subcategories: ["Certificates", "Fees", "Documentation"] },
  { name: "Student Welfare", department: "Student Welfare", min_severity: "High", resolution_deadline_hours: 24, subcategories: ["Counselling", "Scholarship", "Harassment"], sensitive: true },
  { name: "Placement and Career Support", department: "Placement Cell", min_severity: "Medium", resolution_deadline_hours: 120, subcategories: ["Few companies", "Training quality"] },
  { name: "Safety and Security", department: "Facilities Management", min_severity: "Critical", resolution_deadline_hours: 8, subcategories: ["Campus safety", "Ragging", "Harassment"], sensitive: true },
  { name: "Confidential Grievances", department: "Authorized Grievance and Safeguarding Team", min_severity: "Critical", resolution_deadline_hours: 8, subcategories: ["Harassment", "Discrimination", "Ragging"], sensitive: true },
  { name: "General Suggestions", department: "Academic Department", min_severity: "Low", resolution_deadline_hours: 168, subcategories: ["Improvement idea"] },
  { name: "Positive Feedback", department: "Academic Department", min_severity: "Low", resolution_deadline_hours: 168, subcategories: ["Great teaching", "Supportive staff", "Good facilities"] },
];

export const RETAIL_SOURCES = [
  "Customer Review",
  "Store Feedback",
  "Online Form",
  "Employee Feedback",
  "Call-centre Transcript",
  "CSV Import",
];

export const EDUCATION_SOURCES = [
  "Student Feedback",
  "Faculty Feedback",
  "Parent Feedback",
  "Online Form",
  "Employee Feedback",
  "CSV Import",
];

export function taxonomyFor(domain) {
  return domain === "education"
    ? { departments: EDUCATION_DEPARTMENTS, categories: EDUCATION_CATEGORIES, sources: EDUCATION_SOURCES }
    : { departments: RETAIL_DEPARTMENTS, categories: RETAIL_CATEGORIES, sources: RETAIL_SOURCES };
}

export const ORG_TYPES = [
  { value: "retail_store", label: "Retail Store", domain: "retail" },
  { value: "retail_chain", label: "Retail Chain", domain: "retail" },
  { value: "school", label: "School", domain: "education" },
  { value: "college", label: "College", domain: "education" },
  { value: "university", label: "University", domain: "education" },
  { value: "other_education", label: "Other Educational Institution", domain: "education" },
];

export function domainForType(type) {
  return ORG_TYPES.find((t) => t.value === type)?.domain || "retail";
}

export function priorityLevel(score, thresholds = DEFAULT_THRESHOLDS) {
  if (score <= thresholds.low) return "Low";
  if (score <= thresholds.medium) return "Medium";
  if (score <= thresholds.high) return "High";
  return "Critical";
}

export const SEVERITY_FACTOR = { Low: 0.25, Medium: 0.5, High: 0.75, Critical: 1 };